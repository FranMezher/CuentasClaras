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

export async function sendEmailCode(email: string): Promise<void> {
  // En la web, el link del mail vuelve a esta misma página (si está en las Redirect URLs de Supabase;
  // si no, Supabase usa la Site URL). En el teléfono se entra con el código.
  const emailRedirectTo = Platform.OS === 'web' && typeof window !== 'undefined' ? window.location.origin : undefined;
  const { error } = await supabase!.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo } });
  if (error) throw new Error(error.message);
}

export async function verifyEmailCode(email: string, token: string): Promise<void> {
  const { error } = await supabase!.auth.verifyOtp({ email, token, type: 'email' });
  if (error) throw new Error(error.message.includes('expired') || error.message.includes('invalid') ? 'El código no es válido o venció. Pedí uno nuevo.' : error.message);
}
