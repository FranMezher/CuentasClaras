// Prueba el registro con usuario (0006): el trigger lo guarda y username_available avisa si está tomado.
// Correr con: npm run test:db
import { createDb, reporter } from './setup.mjs';

const { db, as } = await createDb();
const { check, fails } = reporter();
const A = '11111111-1111-1111-1111-111111111111';
const B = '22222222-2222-2222-2222-222222222222';
const C = '33333333-3333-3333-3333-333333333333';
const signUp = (id, email, meta) => db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, meta]);
const profile = async (id) => (await db.query(`select display_name, username from profiles where id = $1`, [id])).rows[0];
const available = async (u) => (await as(null, `select public.username_available($1) as ok`, [u])).rows[0].ok;

check(await available('martin.rios'), 'un usuario libre está disponible (consultado sin sesión)');
await signUp(A, 'martin@mail.com', { username: '  Martin.Rios ' });
const p = await profile(A);
check(p.username === 'martin.rios' && p.display_name === 'martin.rios', 'el registro guarda el usuario en minúsculas y lo usa como nombre', JSON.stringify(p));
check(!(await available('MARTIN.rios')), 'después ya no está disponible (sin importar mayúsculas)');
check(!(await available('ab')) && !(await available('con espacio')) && !(await available('ñandú')), 'formatos inválidos no están disponibles');

await fails('dos personas no pueden tener el mismo usuario', signUp(B, 'otro@mail.com', { username: 'martin.rios' }), 'profiles_username_key|duplicate');

await signUp(C, 'google@mail.com', { full_name: 'Sofía Paz' });
const g = await profile(C);
check(g.username === null && g.display_name === 'Sofía Paz', 'con Google o Apple (sin usuario) queda el nombre y el usuario vacío', JSON.stringify(g));
