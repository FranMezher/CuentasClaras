// Base de pruebas: un Postgres en memoria (PGlite) con lo mínimo de Supabase
// (schema auth, auth.uid() y los roles anon y authenticated) y todas las migraciones aplicadas.
import { PGlite } from '@electric-sql/pglite';
import fs from 'node:fs';
import path from 'node:path';

const MIGRATIONS = path.join(import.meta.dirname, '..', 'migrations');

export async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create schema auth;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
  `);
  for (const f of fs.readdirSync(MIGRATIONS).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(fs.readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  }
  // Los permisos que Supabase da por defecto en el schema public.
  await db.exec(`
    grant usage on schema public, auth to anon, authenticated;
    grant all on all tables in schema public to anon, authenticated;
    grant execute on all functions in schema public, auth to anon, authenticated;
  `);

  /** Corre una consulta como un usuario (o como anon si uid es null), con RLS activo. */
  const as = async (uid, sql, params) => {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${uid ?? ''}', false); set role ${uid ? 'authenticated' : 'anon'};`);
    try {
      return await db.query(sql, params);
    } finally {
      await db.exec('reset role');
    }
  };

  const addUser = async (id, email, name) => {
    await db.query(`insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)`, [id, email, { full_name: name }]);
  };

  return { db, as, addUser };
}

/** Pequeño ayudante de reporte: imprime OK/FAIL y deja exitCode en 1 si algo falla. */
export function reporter() {
  const ok = (m) => console.log('OK   ', m);
  const bad = (m) => {
    console.log('FAIL ', m);
    process.exitCode = 1;
  };
  const check = (cond, m, extra = '') => (cond ? ok(m) : bad(m + (extra ? ': ' + extra : '')));
  /** Espera que la promesa falle con ese código (hint) de error. */
  const fails = async (label, promise, code) => {
    try {
      await promise;
      bad(label + ' (no dio error)');
    } catch (e) {
      if (code && e.hint !== code && !new RegExp(code).test(e.message)) bad(`${label}: esperaba ${code}, vino ${e.hint ?? ''} ${e.message}`);
      else ok(`${label} → ${e.message.split('\n')[0]}`);
    }
  };
  return { ok, bad, check, fails };
}
