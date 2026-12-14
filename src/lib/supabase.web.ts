// Cliente de Supabase para la web: usa el localStorage del navegador
// y lee la sesión de la URL al volver de Google o Apple.
// Si faltan las variables de entorno, `supabase` es null y la app funciona en modo local.
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// Lo que trae la URL al volver de un link de ingreso (mail, Google o Apple), leído antes de que
// Supabase la limpie: si el ingreso falla, Supabase no avisa y así la app puede explicar por qué.
export type AuthCallback = { code: boolean; error: string | null; errorCode: string | null };
function readAuthCallback(): AuthCallback | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const get = (k: string) => params.get(k) ?? hash.get(k);
  const code = params.has('code');
  const error = get('error_description') ?? get('error');
  if (!code && !error) return null;
  return { code, error, errorCode: get('error_code') };
}
export const authCallback = readAuthCallback();

export const isSupabaseConfigured = !!url && !!key && !url.includes('TU-PROYECTO');

export const supabase = isSupabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: true,
        flowType: 'pkce',
      },
    })
  : null;
