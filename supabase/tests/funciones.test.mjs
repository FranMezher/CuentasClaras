// Prueba las funciones de la base (0003) y la API con tokens (0004).
// Correr con: npm run test:db
import { createDb, reporter } from './setup.mjs';

const { db, as, addUser } = await createDb();
const { check, fails } = reporter();
const MARTIN = '11111111-1111-1111-1111-111111111111';
const SOFI = '22222222-2222-2222-2222-222222222222';
const AJENO = '33333333-3333-3333-3333-333333333333';
await addUser(MARTIN, 'martin@mail.com', 'Martín Ríos');
await addUser(SOFI, 'sofi@mail.com', 'Sofía Paz');
await addUser(AJENO, 'ajeno@mail.com', 'Ajeno');
const one = async (uid, sql, params) => (await as(uid, sql, params)).rows[0];

// ---- grupos e invitaciones
const g = (await one(MARTIN, `select public.create_group('Bariloche', '🏔️', 'ARS') as id`)).id;
const members = async () => (await db.query(`select id, display_name, user_id, role from group_members where group_id = $1 order by joined_at`, [g])).rows;
check((await members())[0]?.role === 'admin' && (await members())[0]?.display_name === 'Martín Ríos', 'create_group crea el grupo con el creador como admin');
await fails('create_group sin nombre', as(MARTIN, `select public.create_group('  ')`), 'invalid_name');
await fails('create_group sin sesión', as(null, `select public.create_group('X')`), 'not_authenticated');
await fails('ya no se puede insertar un grupo directo', as(MARTIN, `insert into groups (name, created_by) values ('X', '${MARTIN}')`), 'row-level security');

const lu = (await one(MARTIN, `select public.add_guest($1, 'Lucía') as id`, [g])).id;
const juan = (await one(MARTIN, `select public.add_guest($1, 'Juan') as id`, [g])).id;
await fails('invitado con nombre repetido', as(MARTIN, `select public.add_guest($1, 'lucía')`, [g]), 'conflict');
await fails('un no-miembro no suma invitados', as(AJENO, `select public.add_guest($1, 'Intruso')`, [g]), 'not_found');

const code = (await db.query(`select invite_code from groups where id = $1`, [g])).rows[0].invite_code;
const preview = (await one(SOFI, `select public.group_preview($1) as p`, [code])).p;
check(preview.name === 'Bariloche' && preview.guests.length === 2 && !preview.already_member, 'group_preview muestra el grupo y los invitados sin cuenta');
await fails('código de invitación inválido', as(SOFI, `select public.join_group('nope')`), 'not_found');
check((await one(SOFI, `select public.join_group($1) as id`, [code])).id === g, 'join_group suma a Sofía');
check((await one(SOFI, `select public.join_group($1) as id`, [code])).id === g && (await members()).length === 4, 'join_group dos veces no duplica');
const sofi = (await members()).find((m) => m.user_id === SOFI).id;
const martin = (await members()).find((m) => m.user_id === MARTIN).id;

// ---- gastos
const exp = (payers, shares, extra = '') =>
  as(MARTIN, `select public.create_expense($1, 'Nafta', 8400000, 'ARS', 'equal', $2, $3 ${extra}) as id`, [g, payers, shares]);
const eqShares = { [martin]: 2100000, [sofi]: 2100000, [juan]: 2100000, [lu]: 2100000 };
const e1 = (await exp({ [martin]: 8400000 }, eqShares)).rows[0].id;
check(!!e1, 'create_expense guarda un gasto válido');
await fails('pagos que no suman el total', exp({ [martin]: 8000000 }, eqShares), 'payers_mismatch');
await fails('división que no suma el total', exp({ [martin]: 8400000 }, { ...eqShares, [lu]: 100 }), 'split_mismatch');
await fails('miembro de otro grupo', exp({ [martin]: 8400000 }, { ...eqShares, '99999999-9999-9999-9999-999999999999': 0 }), 'invalid_member');
await fails('montos con decimales', exp({ [martin]: 8400000.5 }, eqShares), 'invalid_amount');
await fails('un no-miembro no carga gastos', as(AJENO, `select public.create_expense($1, 'X', 100, 'ARS', 'equal', $2, $3)`, [g, { [martin]: 100 }, { [martin]: 100 }]), 'not_found');
await fails('gasto en dólares sin cotización', as(MARTIN, `select public.create_expense($1, 'Cabaña', 48000, 'USD', 'equal', $2, $3)`, [g, { [sofi]: 59040000 }, { [sofi]: 59040000 }]), 'missing_rate');
const e2 = (await one(MARTIN, `select public.create_expense($1, 'Cabaña', 48000, 'USD', 'equal', $2, $3, 1230, 'blue', 'alojamiento') as id`,
  [g, { [sofi]: 59040000 }, { [martin]: 14760000, [sofi]: 14760000, [juan]: 14760000, [lu]: 14760000 }])).id;
check(!!e2, 'gasto en dólares con cotización (480 US$ × 1230 = $ 590.400)');
await fails('ya no se puede insertar un gasto directo', as(MARTIN, `insert into expenses (group_id, description, amount, currency, split_type, created_by) values ($1, 'X', 1, 'ARS', 'equal', $2)`, [g, MARTIN]), 'row-level security');

await as(MARTIN, `select public.update_expense($1, 'Nafta y peaje', 8800000, 'ARS', 'equal', $2, $3)`, [e1, { [martin]: 8800000 }, { [martin]: 2200000, [sofi]: 2200000, [juan]: 2200000, [lu]: 2200000 }]);
check((await db.query(`select amount from expenses where id = $1`, [e1])).rows[0].amount == 8800000, 'update_expense cambia el monto y las partes');

// ---- balances y pagos
const bal = async () => Object.fromEntries((await as(SOFI, `select * from public.group_balances($1)`, [g])).rows.map((r) => [r.member_id, Number(r.net)]));
let b = await bal();
check(b[martin] === 8800000 - 2200000 - 14760000 && b[sofi] === 59040000 - 2200000 - 14760000, 'group_balances calcula los netos', JSON.stringify(b));
check(Object.values(b).reduce((x, y) => x + y, 0) === 0, 'los balances suman cero');
await fails('un no-miembro no ve balances', as(AJENO, `select * from public.group_balances($1)`, [g]), 'not_found');
await fails('pago mayor que la deuda', as(MARTIN, `select public.record_settlement($1, $2, $3, 999999999)`, [g, martin, sofi]), 'exceeds_debt');
await fails('pago a quien no le deben', as(MARTIN, `select public.record_settlement($1, $2, $3, 100)`, [g, sofi, martin]), 'nothing_owed');
await as(MARTIN, `select public.record_settlement($1, $2, $3, 8160000, 'transfer')`, [g, martin, sofi]);
b = await bal();
check(b[martin] === 0, 'record_settlement deja a Martín en cero', JSON.stringify(b));

await as(MARTIN, `select public.delete_expense($1)`, [e2]);
check((await as(MARTIN, `select count(*)::int n from active_expenses`)).rows[0].n === 1, 'delete_expense lo saca de los gastos activos');
await fails('borrar dos veces', as(MARTIN, `select public.delete_expense($1)`, [e2]), 'not_found');
await db.query(`update expenses set deleted_at = null where id = $1`, [e2]);

// ---- unirse en el lugar de un invitado
const GUEST_USER = '44444444-4444-4444-4444-444444444444';
await addUser(GUEST_USER, 'lucia@mail.com', 'Lucía Gómez');
await as(GUEST_USER, `select public.join_group($1, $2)`, [code, lu]);
check((await db.query(`select user_id from group_members where id = $1`, [lu])).rows[0].user_id === GUEST_USER, 'join_group con claim: Lucía se queda con su lugar y sus gastos');
await fails('tomar un lugar ya tomado', as(AJENO, `select public.join_group($1, $2)`, [code, lu]), 'conflict');

// ---- tokens y API
const tok = (await one(MARTIN, `select public.create_api_token('Planilla', array['groups:read','expenses:read','expenses:write']) as t`)).t;
check(tok.token.startsWith('cc_live_') && tok.token.length === 72, 'create_api_token devuelve el token una sola vez');
check((await db.query(`select token_hash from api_tokens where id = $1`, [tok.id])).rows[0].token_hash !== tok.token, 'se guarda solo el hash');
check((await as(SOFI, `select * from api_tokens`)).rows.length === 0, 'otro usuario no ve tus tokens');
await fails('token con permisos inválidos', as(MARTIN, `select public.create_api_token('X', array['admin'])`), 'invalid_scope');

const me = (await one(null, `select public.api_me($1) as r`, [tok.token])).r;
check(me.user_id === MARTIN && me.display_name === 'Martín Ríos', 'api_me con el token (rol anon, sin sesión)');
await fails('token inválido', as(null, `select public.api_me('cc_live_falso')`), 'invalid_token');
const groups = (await one(null, `select public.api_groups($1) as r`, [tok.token])).r;
check(groups.length === 1 && groups[0].my_member_id === martin, 'api_groups lista los grupos y tu id de miembro');
const ctx = (await one(null, `select public.api_expense_context($1, $2, 'ARS') as r`, [tok.token, g])).r;
check(ctx.base_currency === 'ARS' && ctx.member_ids.length === 4 && Number(ctx.rate) === 1, 'api_expense_context devuelve base, miembros y cotización');
const ctxUsd = (await one(null, `select public.api_expense_context($1, $2, 'USD') as r`, [tok.token, g])).r;
check(ctxUsd.rate === null, 'sin cotizaciones guardadas, el dólar viene sin valor');
await db.query(`insert into exchange_rates (currency, kind, rate) values ('USD', 'blue', 1230), ('USD', 'oficial', 1045), ('BRL', 'ref', 215)`);
const ctxUsd2 = (await one(null, `select public.api_expense_context($1, $2, 'USD', 'oficial') as r`, [tok.token, g])).r;
check(Number(ctxUsd2.rate) === 1045 && ctxUsd2.rate_source === 'oficial', 'con cotizaciones guardadas usa la pedida (oficial)');

const apiExp = (ext) => one(null, `select public.api_create_expense($1, $2, 'Súper', 960000, 'ARS', 'shares', $3, $4, null, null, 'super', null, $5) as r`,
  [tok.token, g, { [martin]: 960000 }, { [martin]: 160000, [sofi]: 160000, [juan]: 320000, [lu]: 320000 }, ext]);
const c1 = (await apiExp('fila-7')).r;
check(c1.created === true && c1.source === 'api', 'api_create_expense crea el gasto con source = api');
const c2 = (await apiExp('fila-7')).r;
check(c2.created === false && c2.id === c1.id, 'el mismo external_id devuelve el gasto existente (sin duplicar)');
const list = (await one(null, `select public.api_expenses($1, $2) as r`, [tok.token, g])).r;
check(list.length === 3 && list[0].id === c1.id && Object.keys(list[0].split).length === 4, 'api_expenses lista los gastos, el más nuevo primero');
await fails('el token no tiene permiso para pagos', as(null, `select public.api_record_settlement($1, $2, $3, $4, 100)`, [tok.token, g, sofi, martin]), 'insufficient_scope');
const balances = (await one(null, `select public.api_balances($1, $2) as r`, [tok.token, g])).r;
check(balances.members.reduce((s, m) => s + Number(m.net), 0) === 0, 'api_balances suma cero');
await fails('la API no deja tocar grupos ajenos', as(null, `select public.api_group($1, $2)`, [(await one(AJENO, `select public.create_api_token('x') as t`)).t.token, g]), 'not_found');

await as(MARTIN, `select public.revoke_api_token($1)`, [tok.id]);
await fails('token revocado', as(null, `select public.api_me($1)`, [tok.token]), 'invalid_token');

const tok2 = (await one(MARTIN, `select public.create_api_token('Bot') as t`)).t;
for (let i = 0; i < 60; i++) await as(null, `select public.api_me($1)`, [tok2.token]);
await fails('más de 60 pedidos por minuto', as(null, `select public.api_me($1)`, [tok2.token]), 'rate_limited');

// ---- funciones privadas no expuestas
await fails('anon no puede llamar funciones de private', as(null, `select private.group_balances($1, $2)`, [MARTIN, g]), 'permission denied');
await fails('authenticated tampoco', as(MARTIN, `select private.create_group($1, 'X', null, 'ARS', null, null)`, [SOFI]), 'permission denied');
