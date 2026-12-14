// Prueba la API pública de punta a punta: el handler de la Edge Function contra
// las funciones reales de la base (PGlite), como lo haría un cliente con curl.
// Correr con: npm run test:db
import { handle } from '../functions/api/handler.ts';
import { createDb, reporter } from './setup.mjs';

const { db, as, addUser } = await createDb();
const { check } = reporter();
const MARTIN = '11111111-1111-1111-1111-111111111111';
const AJENO = '33333333-3333-3333-3333-333333333333';
await addUser(MARTIN, 'martin@mail.com', 'Martín Ríos');
await addUser(AJENO, 'ajeno@mail.com', 'Ajeno');

// rpc: igual que PostgREST, llama public.<fn>(p_x => ...) con el rol anon.
const rpc = async (fn, args) => {
  const keys = Object.keys(args);
  const sql = `select public.${fn}(${keys.map((k, i) => `${k} => $${i + 1}`).join(', ')}) as r`;
  try {
    const res = await as(null, sql, keys.map((k) => args[k]));
    return { data: res.rows[0]?.r ?? null, error: null };
  } catch (e) {
    return { data: null, error: { message: e.message, hint: e.hint } };
  }
};

const BASE = 'https://proyecto.supabase.co/functions/v1/api/v1';
const api = async (method, path, { token, body, headers = {} } = {}) => {
  const res = await handle(
    new Request(BASE + path, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { 'content-type': 'application/json' } : {}), ...headers },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
    }),
    rpc,
  );
  return { status: res.status, body: res.status === 204 ? null : await res.json() };
};

// Grupo con Martín, Sofía (invitada), Juan (invitado) y Lucía (invitada), en pesos.
const g = (await as(MARTIN, `select public.create_group('Bariloche', '🏔️', 'ARS') as id`)).rows[0].id;
for (const n of ['Sofía', 'Juan', 'Lucía']) await as(MARTIN, `select public.add_guest($1, $2)`, [g, n]);
const token = (await as(MARTIN, `select public.create_api_token('Planilla', array['groups:read','expenses:read','expenses:write','settlements:write']) as t`)).rows[0].t.token;
const readOnly = (await as(MARTIN, `select public.create_api_token('Solo lectura', array['groups:read']) as t`)).rows[0].t.token;
await db.query(`insert into exchange_rates (currency, kind, rate) values ('USD', 'blue', 1230), ('USD', 'oficial', 1045)`);

let r = await api('GET', '/me');
check(r.status === 401 && r.body.error === 'invalid_token', 'sin token → 401');
r = await api('GET', '/me', { token: 'cc_live_falso' });
check(r.status === 401, 'token falso → 401', JSON.stringify(r));
r = await api('GET', '/me', { token });
check(r.status === 200 && r.body.display_name === 'Martín Ríos', 'GET /me');
r = await api('GET', '/groups', { token });
check(r.status === 200 && r.body.data.length === 1 && r.body.data[0].id === g, 'GET /groups');
r = await api('GET', `/groups/${g}/members`, { token });
check(r.status === 200 && r.body.data.length === 4, 'GET /groups/:id/members');
const [me, sofi, juan, lu] = r.body.data.map((m) => m.id);
r = await api('GET', '/groups/no-es-un-uuid/members', { token });
check(r.status === 404, 'id de grupo inválido → 404');

// Cargar gastos
r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'Nafta', amount: 8400000, split: { type: 'equal' } } });
check(r.status === 201 && r.body.paid_by[me] === 8400000 && Object.keys(r.body.split).length === 4 && r.body.source === 'api', 'POST gasto en partes iguales (pagó el dueño del token)', JSON.stringify(r.body));

r = await api('POST', `/groups/${g}/expenses`, {
  token,
  body: { description: 'Cabaña', amount: 48000, currency: 'USD', paid_by: { [sofi]: 48000 }, split: { type: 'equal' }, category: 'alojamiento' },
});
check(r.status === 201 && r.body.base_amount === 59040000 && r.body.rate_source === 'blue' && r.body.paid_by[sofi] === 59040000, 'POST gasto en dólares usa el blue guardado', JSON.stringify(r.body));

r = await api('POST', `/groups/${g}/expenses`, {
  token,
  body: { description: 'Cena', amount: 10000, currency: 'USD', rate_kind: 'oficial', split: { type: 'equal', members: [me, sofi] } },
});
check(r.status === 201 && r.body.base_amount === 10450000 && Object.keys(r.body.split).length === 2, 'POST con dólar oficial y solo dos personas');

r = await api('POST', `/groups/${g}/expenses`, {
  token,
  body: { description: 'Supermercado', amount: 9600000, paid_by: { [juan]: 9600000 }, split: { type: 'shares', shares: { [me]: 1, [sofi]: 1, [juan]: 2, [lu]: 2 } } },
});
check(r.status === 201 && r.body.split[juan] === 3200000, 'POST por partes');

r = await api('POST', `/groups/${g}/expenses`, {
  token,
  body: { description: 'Entradas', amount: 3000, split: { type: 'percentage', percentages: { [me]: 50, [sofi]: 25, [lu]: 25 } } },
});
check(r.status === 201 && r.body.split[me] === 1500, 'POST por porcentaje');

r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'Mal', amount: 9600000, split: { type: 'exact', amounts: { [me]: 1, [sofi]: 2 } } } });
check(r.status === 400 && r.body.error === 'split_mismatch', 'montos exactos que no suman → 400 split_mismatch', JSON.stringify(r.body));
r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'Mal', amount: 84000.5, split: { type: 'equal' } } });
check(r.status === 400 && r.body.error === 'invalid_request', 'monto con decimales → 400');
r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'Mal', amount: 100, currency: 'BRL', split: { type: 'equal' } } });
check(r.status === 400 && r.body.error === 'missing_rate', 'moneda sin cotización guardada → 400 missing_rate');
r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'Real', amount: 1000, currency: 'BRL', exchange_rate: 215, split: { type: 'equal' } } });
check(r.status === 201 && r.body.rate_source === 'manual' && r.body.base_amount === 215000, 'moneda con exchange_rate a mano');
r = await api('POST', `/groups/${g}/expenses`, { token, body: { description: 'X', amount: 100, split: { type: 'equal', members: ['00000000-0000-0000-0000-000000000000'] } } });
check(r.status === 400 && r.body.error === 'invalid_member', 'miembro desconocido → 400 invalid_member');
r = await api('POST', `/groups/${g}/expenses`, { token, body: '{no es json' });
check(r.status === 400, 'cuerpo que no es JSON → 400');

// Idempotencia
const idem = { token, body: { description: 'Peaje', amount: 250000, split: { type: 'equal' } }, headers: { 'idempotency-key': 'peaje-123' } };
const first = await api('POST', `/groups/${g}/expenses`, idem);
const second = await api('POST', `/groups/${g}/expenses`, idem);
check(first.status === 201 && second.status === 200 && first.body.id === second.body.id, 'Idempotency-Key: el reintento devuelve 200 con el mismo gasto');

// Permisos
r = await api('POST', `/groups/${g}/expenses`, { token: readOnly, body: { description: 'X', amount: 100, split: { type: 'equal' } } });
check(r.status === 403 && r.body.error === 'insufficient_scope', 'token sin expenses:write → 403');
const ajeno = (await as(AJENO, `select public.create_api_token('x') as t`)).rows[0].t.token;
r = await api('GET', `/groups/${g}/expenses`, { token: ajeno });
check(r.status === 404, 'token de otro usuario no ve el grupo → 404');

// Listado, balances y pagos
r = await api('GET', `/groups/${g}/expenses?limit=2`, { token });
check(r.status === 200 && r.body.data.length === 2 && r.body.next_before, 'GET gastos paginados');
const page2 = await api('GET', `/groups/${g}/expenses?limit=100&before=${encodeURIComponent(r.body.next_before)}`, { token });
check(page2.body.data.length === 5, 'segunda página', String(page2.body.data?.length));
r = await api('GET', `/groups/${g}/balances`, { token });
const net = Object.fromEntries(r.body.members.map((m) => [m.member_id, m.net]));
check(r.status === 200 && Object.values(net).reduce((a, b) => a + b, 0) === 0 && r.body.transfers.length > 0, 'GET balances suma cero y trae pagos sugeridos');
const t = r.body.transfers[0];
r = await api('POST', `/groups/${g}/settlements`, { token, body: { from: t.from, to: t.to, amount: t.amount, method: 'cash' } });
check(r.status === 201 && r.body.method === 'cash', 'POST pago');
r = await api('POST', `/groups/${g}/settlements`, { token, body: { from: t.from, to: t.to, amount: 1 } });
check(r.status === 400 && /nothing_owed|exceeds_debt/.test(r.body.error), 'pagar de más → 400');

r = await api('DELETE', `/groups/${g}/expenses/${first.body.id}`, { token });
check(r.status === 204, 'DELETE gasto → 204');
r = await api('DELETE', `/groups/${g}/expenses/${first.body.id}`, { token });
check(r.status === 404, 'DELETE de nuevo → 404');
r = await api('GET', '/nada', { token });
check(r.status === 404, 'ruta inexistente → 404');
r = await api('OPTIONS', '/groups');
check(r.status === 204, 'OPTIONS (CORS) → 204');
