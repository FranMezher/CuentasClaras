// Cliente de Supabase para la web: usa el localStorage del navegador
// y lee la sesión de la URL al volver de Google o Apple.
// Si faltan las variables de entorno, `supabase` es null y la app funciona en modo local.
import { createClient } from '@supabase/supabase-js';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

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
