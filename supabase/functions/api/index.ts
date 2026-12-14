// Edge Function "api": la API pública de Cuentas Claras.
// URL: https://<proyecto>.supabase.co/functions/v1/api/v1/...
//
// Usa solo la clave publicable: la autenticación la hace la base con el token
// del usuario (funciones api_*). Se publica sin verificación de JWT de Supabase,
// porque los clientes mandan su token personal (ver supabase/config.toml).
import { handle, type Rpc } from './handler.ts';

declare const Deno: {
  env: { get(key: string): string | undefined };
  serve(handler: (req: Request) => Response | Promise<Response>): void;
};

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const PUBLIC_KEY = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!;

const rpc: Rpc = async (fn, args) => {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  });
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return { data: body, error: null };
  return { data: null, error: body ?? { message: `Error de la base (${res.status}).` } };
};

Deno.serve((req) => handle(req, rpc));
