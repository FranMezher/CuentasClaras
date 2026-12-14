// Cliente de Supabase para iPhone y Android: guarda la sesión con expo-sqlite.
// Si faltan las variables de entorno, `supabase` es null y la app funciona en modo local.
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

// En el teléfono el ingreso por link se resuelve en auth.ts; esto es solo para la web.
export type AuthCallback = { code: boolean; error: string | null; errorCode: string | null };
export const authCallback: AuthCallback | null = null;

export const isSupabaseConfigured = !!url && !!key && !url.includes('TU-PROYECTO');

export const supabase = isSupabaseConfigured
  ? createClient(url!, key!, {
      auth: {
        storage: localStorage,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        flowType: 'pkce',
      },
    })
  : null;

// Refresca la sesión solo mientras la app está en primer plano.
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
