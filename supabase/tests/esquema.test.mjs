// Prueba las migraciones en un Postgres en memoria (PGlite), sin Docker ni Supabase.
// Simula lo mínimo de Supabase (schema auth, auth.uid() y el rol authenticated)
// y verifica los permisos (RLS) actuando como distintos usuarios.
// Correr con: npm run test:db
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';
const dir = path.join(import.meta.dirname, '..', 'migrations');
const db = new PGlite();
const ok = (m) => console.log('OK   ', m);
const bad = (m) => { console.log('FAIL ', m); process.exitCode = 1; };
const U1='11111111-1111-1111-1111-111111111111',U2='22222222-2222-2222-2222-222222222222',U3='33333333-3333-3333-3333-333333333333';
await db.exec(`
create schema auth;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create role authenticated nologin;
`);
await db.exec(fs.readFileSync(path.join(dir, '0001_esquema_inicial.sql'), 'utf8'));
// usuario previo al trigger, para probar el backfill
await db.exec(`insert into auth.users (id, email) values ('${U3}', 'vieja@mail.com')`);
await db.exec(fs.readFileSync(path.join(dir, '0002_correcciones_esquema.sql'), 'utf8'));
await db.exec(`grant usage on schema public, auth to authenticated; grant all on all tables in schema public to authenticated; grant execute on all functions in schema public, auth to authenticated;`);
ok('migraciones 0001 y 0002 aplicadas');

await db.exec(`insert into auth.users (id, email, raw_user_meta_data) values
 ('${U1}', 'martin@mail.com', '{"full_name":"Martín Ríos"}'), ('${U2}', 'sofi.paz@mail.com', '{}')`);
const names = (await db.query(`select id, display_name from profiles order by display_name`)).rows.map(r => r.display_name);
JSON.stringify(names) === JSON.stringify(['Martín Ríos','sofi.paz','vieja']) ? ok('perfiles creados: ' + names.join(', ')) : bad('perfiles: ' + JSON.stringify(names));

const as = async (uid, sql) => {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid}', false); set role authenticated;`);
  try { return await db.query(sql); } finally { await db.exec('reset role'); }
};
const expectErr = async (label, uid, sql, re) => {
  try { await (uid ? as(uid, sql) : db.query(sql)); bad(label + ' (no dio error)'); }
  catch (e) { (re && !re.test(e.message)) ? bad(label + ': ' + e.message) : ok(label + ' → ' + e.message.split('\n')[0]); }
};

// U1 crea un grupo y se agrega como admin
const g = (await as(U1, `insert into groups (name, created_by) values ('Bariloche', '${U1}') returning id`)).rows[0].id;
const me = (await as(U1, `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${U1}', 'Martín', 'admin') returning id`)).rows[0].id;
ok('el creador se agrega como admin (con returning)');
const guest = (await as(U1, `insert into group_members (group_id, display_name, hue) values ('${g}', 'Lucía', 85) returning id`)).rows[0].id;
ok('un miembro suma a un invitado sin cuenta');
await expectErr('nadie se agrega a sí mismo como admin de un grupo ajeno', U2, `insert into group_members (group_id, user_id, display_name, role) values ('${g}', '${U2}', 'Sofi', 'admin')`, /row-level security/);
await expectErr('un no-miembro no puede sumar invitados', U2, `insert into group_members (group_id, display_name) values ('${g}', 'Intruso')`, /row-level security/);
(await as(U2, `select * from groups`)).rows.length === 0 ? ok('un no-miembro no ve el grupo') : bad('un no-miembro ve el grupo');

// U2 entra como miembro común (en la app será por join_group)
const sofi = (await db.query(`insert into group_members (group_id, user_id, display_name) values ('${g}', '${U2}', 'Sofi') returning id`)).rows[0].id;
(await as(U2, `delete from group_members where id = '${guest}' returning id`)).rows.length === 0 ? ok('un miembro común no puede quitar a otros') : bad('un miembro común quitó a otro');
(await as(U2, `update group_members set role = 'admin' where id = '${sofi}' returning id`)).rows.length === 0 ? ok('un miembro común no puede hacerse admin') : bad('un miembro común se hizo admin');
(await as(U2, `update groups set name = 'Hackeado' where id = '${g}' returning id`)).rows.length === 0 ? ok('un miembro común no puede editar el grupo') : bad('un miembro común editó el grupo');
(await as(U1, `update groups set name = 'Bariloche 2026' where id = '${g}' returning id`)).rows.length === 1 ? ok('el admin edita el grupo') : bad('el admin no pudo editar el grupo');

// Gastos
const e = (await as(U1, `insert into expenses (group_id, description, amount, currency, exchange_rate, rate_source, split_type, created_by, external_id)
  values ('${g}', 'Cabaña', 10000, 'CLP', 1.32, 'ref', 'equal', '${U1}', 'fila-1') returning id`)).rows[0].id;
ok("se acepta rate_source = 'ref'");
await as(U1, `insert into expense_payers values ('${e}', '${me}', 13200)`);
await as(U1, `insert into expense_shares (expense_id, member_id, amount) values ('${e}', '${me}', 6600), ('${e}', '${guest}', 6600)`);
(await as(U1, `select source from expenses where id = '${e}'`)).rows[0].source === 'app' ? ok("source por defecto = 'app'") : bad('source');
await expectErr('external_id repetido en el mismo grupo', U1, `insert into expenses (group_id, description, amount, currency, split_type, created_by, external_id) values ('${g}', 'Otra', 1, 'ARS', 'equal', '${U1}', 'fila-1')`, /expenses_external_id_unique/);
await expectErr('no se puede borrar un miembro con gastos', U1, `delete from group_members where id = '${guest}'`, /foreign key/);
await expectErr('nadie se paga a sí mismo', U1, `insert into settlements (group_id, from_member, to_member, amount, currency, created_by) values ('${g}', '${me}', '${me}', 100, 'ARS', '${U1}')`, /settlements_distinct_members/);
const s = (await as(U1, `insert into settlements (group_id, from_member, to_member, amount, currency, created_by, method) values ('${g}', '${sofi}', '${me}', 100, 'ARS', '${U1}', 'cash') returning method, paid_on`)).rows[0];
s.method === 'cash' && s.paid_on ? ok('pago con método y fecha') : bad('pago');
await expectErr('método de pago inválido', U1, `insert into settlements (group_id, from_member, to_member, amount, currency, created_by, method) values ('${g}', '${sofi}', '${me}', 100, 'ARS', '${U1}', 'cripto')`, /check/);

// Vista de gastos activos
await as(U1, `update expenses set deleted_at = now() where id = '${e}'`);
(await as(U1, `select * from active_expenses`)).rows.length === 0 ? ok('active_expenses excluye los borrados') : bad('active_expenses muestra borrados');
await db.query(`update expenses set deleted_at = null where id = '${e}'`);
(await as(U3, `select * from active_expenses`)).rows.length === 0 ? ok('active_expenses respeta los permisos (otro usuario no ve nada)') : bad('active_expenses filtra gastos ajenos');
(await as(U2, `select * from active_expenses`)).rows.length === 1 ? ok('un miembro ve los gastos activos del grupo') : bad('un miembro no ve los gastos');
const admins = (await db.query(`select count(*)::int n from group_members where role = 'admin'`)).rows[0].n;
admins === 1 ? ok('un solo admin en el grupo') : bad('admins: ' + admins);
