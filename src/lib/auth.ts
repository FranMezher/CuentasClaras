// Ingreso con Google y Apple (Supabase Auth).
// - Web: redirección completa; al volver, supabase.web.ts lee la sesión de la URL.
// - iPhone y Android: se abre el navegador del sistema y se vuelve a cuentasclaras://
//   con un código que se canjea por la sesión (PKCE).
// - Apple en iPhone: inicio nativo con expo-apple-authentication.
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';

/** Devuelve false si la persona canceló. */
export async function signInWithProvider(provider: 'google' | 'apple'): Promise<boolean> {
  const sb = supabase;
  if (!sb) throw new Error('Supabase no está configurado.');

  if (Platform.OS === 'web') {
    const { error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo: window.location.origin } });
    if (error) throw new Error(error.message);
    return true;
  }

  if (provider === 'apple' && Platform.OS === 'ios' && (await AppleAuthentication.isAvailableAsync())) {
    return signInWithAppleNative();
  }

  const redirectTo = Linking.createURL('/');
  const { data, error } = await sb.auth.signInWithOAuth({ provider, options: { redirectTo, skipBrowserRedirect: true } });
  if (error || !data.url) throw new Error(error?.message ?? 'No pudimos abrir el ingreso.');
  const res = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (res.type !== 'success') return false;
  const params = Linking.parse(res.url).queryParams ?? {};
  const code = typeof params.code === 'string' ? params.code : null;
  if (!code) {
    const msg = typeof params.error_description === 'string' ? params.error_description : null;
    throw new Error(msg ?? 'No pudimos completar el ingreso.');
  }
  const { error: exchangeError } = await sb.auth.exchangeCodeForSession(code);
  if (exchangeError) throw new Error(exchangeError.message);
  return true;
}

async function signInWithAppleNative(): Promise<boolean> {
  const sb = supabase!;
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') return false;
    throw e;
  }
  if (!credential.identityToken) throw new Error('Apple no devolvió el token de ingreso.');
  const { data, error } = await sb.auth.signInWithIdToken({ provider: 'apple', token: credential.identityToken });
  if (error) throw new Error(error.message);

  // Apple manda el nombre solo la primera vez: se guarda en el perfil.
  const name = credential.fullName ? AppleAuthentication.formatFullName(credential.fullName).trim() : '';
  if (name && data.user) await sb.from('profiles').update({ display_name: name }).eq('id', data.user.id);
  return true;
}

// ── Email, usuario y contraseña ───────────────────────────────────────────────

export const USERNAME = /^[a-z0-9_.]{3,20}$/;
export const MIN_PASSWORD = 8;

/** Dónde vuelve un link de Supabase (confirmar cuenta, cambiar contraseña). */
function returnUrl(path: string): string {
  return Platform.OS === 'web' && typeof window !== 'undefined' ? `${window.location.origin}${path}` : Linking.createURL(path);
}

/** Los mensajes de Supabase vienen en inglés: los más comunes, en castellano. */
function authError(message: string): Error {
  const m = message.toLowerCase();
  if (m.includes('invalid login credentials')) return new Error('El email o la contraseña no son correctos.');
  if (m.includes('email not confirmed')) return new Error('Todavía no confirmaste tu email. Buscá el mail que te mandamos.');
  if (m.includes('already registered') || m.includes('already exists')) return new Error('Ya hay una cuenta con ese email. Entrá con tu contraseña.');
  if (m.includes('password should be') || m.includes('weak')) return new Error(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`);
  if (m.includes('rate limit') || m.includes('too many')) return new Error('Demasiados intentos. Esperá unos minutos y probá de nuevo.');
  if (m.includes('database error saving new user')) return new Error('Ese usuario ya está tomado. Probá con otro.');
  if (m.includes('fetch') || m.includes('network')) return new Error('No hay conexión. Revisá internet y probá de nuevo.');
  return new Error(message);
}

/** Qué proveedores están activos en Supabase (los botones de Google y Apple se muestran solo si lo están). */
export async function enabledProviders(): Promise<{ google: boolean; apple: boolean }> {
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!supabase || !url || !key) return { google: false, apple: false };
  try {
    const res = await fetch(`${url.replace(/\/$/, '')}/auth/v1/settings`, { headers: { apikey: key } });
    const s = (await res.json()) as { external?: Record<string, boolean> };
    return { google: !!s.external?.google, apple: !!s.external?.apple };
  } catch {
    return { google: false, apple: false };
  }
}

export async function usernameAvailable(username: string): Promise<boolean> {
  const { data, error } = await supabase!.rpc('username_available', { p_username: username });
  if (error) throw authError(error.message);
  return !!data;
}

/** Crea la cuenta. Devuelve 'confirm' si Supabase pide confirmar el email antes de entrar. */
export async function signUpWithPassword(email: string, username: string, password: string): Promise<'ok' | 'confirm'> {
  if (!(await usernameAvailable(username))) throw new Error('Ese usuario ya está tomado. Probá con otro.');
  const { data, error } = await supabase!.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: returnUrl('/') } });
  if (error) throw authError(error.message);
  // Si el email ya existe, Supabase no da error: devuelve un usuario sin identidades.
  if (data.user && data.user.identities?.length === 0) throw authError('already registered');
  return data.session ? 'ok' : 'confirm';
}

export async function signInWithPassword(email: string, password: string): Promise<void> {
  const { error } = await supabase!.auth.signInWithPassword({ email, password });
  if (error) throw authError(error.message);
}

export async function sendPasswordReset(email: string): Promise<void> {
  const { error } = await supabase!.auth.resetPasswordForEmail(email, { redirectTo: returnUrl('/nueva-clave') });
  if (error) throw authError(error.message);
}

export async function updatePassword(password: string): Promise<void> {
  const { error } = await supabase!.auth.updateUser({ password });
  if (error) throw authError(error.message);
}

/** En el teléfono, el link del mail abre la app con ?code=...: se canjea por la sesión. */
export async function exchangeLinkCode(code: string): Promise<void> {
  const { error } = await supabase!.auth.exchangeCodeForSession(code);
  if (error) throw new Error('El link venció o ya se usó. Pedí uno nuevo.');
}
