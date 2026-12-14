// Copia la lógica compartida de la app a las Edge Functions (Supabase solo publica
// lo que está dentro de supabase/functions). Con --check falla si quedaron distintas.
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const FILES = [['src/lib/balances.ts', 'supabase/functions/_shared/balances.ts']];
const HEADER = '// GENERADO desde src/lib/balances.ts con `npm run sync:shared`. No editar acá.\n';
const check = process.argv.includes('--check');
let stale = false;

for (const [from, to] of FILES) {
  const want = HEADER + fs.readFileSync(path.join(root, from), 'utf8');
  const dest = path.join(root, to);
  const have = fs.existsSync(dest) ? fs.readFileSync(dest, 'utf8') : null;
  if (have === want) continue;
  if (check) {
    console.error(`${to} no coincide con ${from}. Corré npm run sync:shared.`);
    stale = true;
  } else {
    fs.writeFileSync(dest, want);
    console.log(`Copiado ${from} → ${to}`);
  }
}
if (stale) process.exit(1);
