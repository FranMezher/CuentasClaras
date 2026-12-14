// Edge Function "fetch-rates": trae el dólar oficial y blue, el real y el peso chileno
// de dolarapi.com y actualiza exchange_rates. La llama un cron de la base cada 30 minutos
// (ver docs/despliegue.md). Es la única parte que usa la clave secreta, y solo en el servidor.
import { SOURCES, toRows, type Quote } from './rates.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SECRET_KEY = Deno.env.get('SUPABASE_SECRET_KEY') ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

async function getJson<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url, { headers: { accept: 'application/json' } });
    return res.ok ? ((await res.json()) as T) : null;
  } catch {
    return null;
  }
}

Deno.serve(async () => {
  const [dolares, brl, clp] = await Promise.all([
    getJson<Quote[]>(SOURCES.dolares),
    getJson<Quote>(SOURCES.brl),
    getJson<Quote>(SOURCES.clp),
  ]);
  const rows = toRows(dolares ?? [], brl, clp);
  if (!rows.length) return Response.json({ ok: false, error: 'dolarapi.com no respondió' }, { status: 502 });

  const headers: Record<string, string> = {
    apikey: SECRET_KEY,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };
  // Las claves viejas (service_role) son JWT y van también en Authorization.
  if (SECRET_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SECRET_KEY}`;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/exchange_rates?on_conflict=currency,kind`, {
    method: 'POST',
    headers,
    body: JSON.stringify(rows),
  });
  if (!res.ok) return Response.json({ ok: false, error: await res.text() }, { status: 500 });
  return Response.json({ ok: true, updated: rows });
});
