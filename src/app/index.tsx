// 01 · Bienvenida: crear cuenta o entrar con email y contraseña; Apple y Google si están activos en Supabase.
// Sin Supabase configurado, los botones entran en modo local (datos en memoria).
import { Redirect, router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Btn, Logo, Screen, T, shadow } from '@/components/ui';
import { enabledProviders, signInWithProvider } from '@/lib/auth';
import { getPref } from '@/lib/prefs';
import { useStore } from '@/state/store';
import { AVATAR_INK, avatarColor, useAppTheme } from '@/theme/theme';

export default function Welcome() {
  const { c } = useAppTheme();
  const { signedIn, signInLocal, mode, flash } = useStore();
  const [busy, setBusy] = useState<'apple' | 'google' | null>(null);
  const [providers, setProviders] = useState({ google: false, apple: false });
  useEffect(() => {
    if (mode !== 'supabase') return;
    let alive = true;
    enabledProviders().then((p) => alive && setProviders(p));
    return () => {
      alive = false;
    };
  }, [mode]);
  if (signedIn) {
    // Si llegó por un link de invitación antes de ingresar, vuelve a esa invitación.
    const pending = getPref<string | null>('pendingInvite', null);
    return pending ? <Redirect href={{ pathname: '/u/[code]', params: { code: pending } }} /> : <Redirect href="/grupos" />;
  }

  const provider = async (p: 'apple' | 'google') => {
    if (mode === 'local') return signInLocal();
    setBusy(p);
    try {
      await signInWithProvider(p);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'No pudimos completar el ingreso.', 'error');
    } finally {
      setBusy(null);
    }
  };
  const email = (modo: 'crear' | 'entrar') => (mode === 'local' ? signInLocal() : router.push({ pathname: '/ingresar', params: { modo } }));

  return (
    <Screen
      scroll={false}
      contentStyle={{ paddingHorizontal: 24, paddingTop: 16, maxWidth: 460 }}
      footer={
        <View style={{ gap: 10, maxWidth: 412, width: '100%', alignSelf: 'center' }}>
          {providers.apple && <Btn label={busy === 'apple' ? 'Abriendo Apple…' : 'Continuar con Apple'} variant="ink" height={52} disabled={!!busy} onPress={() => provider('apple')} />}
          {providers.google && (
            <Btn label={busy === 'google' ? 'Abriendo Google…' : 'Continuar con Google'} variant="surface" height={52} disabled={!!busy} onPress={() => provider('google')} style={{ borderWidth: 1.5, borderColor: c.line }} />
          )}
          <Btn label="Crear cuenta" variant={providers.apple || providers.google ? 'soft' : 'primary'} height={52} disabled={!!busy} onPress={() => email('crear')} />
          <Btn label="Ya tengo cuenta" variant="ghost" height={52} disabled={!!busy} onPress={() => email('entrar')} />
          {mode === 'local' && (
            <T size={12} color={c.warn} style={{ textAlign: 'center' }}>
              Modo local: falta configurar Supabase, los datos no se guardan.
            </T>
          )}
          <T size={12} color={c.ink2} style={{ textAlign: 'center', marginTop: 4 }}>
            Al continuar aceptás los Términos y la Política de privacidad.
          </T>
        </View>
      }>
      <Logo size={36} />
      <View style={{ flex: 1, justifyContent: 'center', gap: 26 }}>
        <View style={{ gap: 12 }}>
          <View style={{ alignSelf: 'flex-start', transform: [{ rotate: '-2deg' }], flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: 16, paddingVertical: 10, paddingLeft: 10, paddingRight: 14, ...shadow(2), shadowOpacity: 0.08 }}>
            <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: avatarColor(150), alignItems: 'center', justifyContent: 'center' }}>
              <T size={13} w={700} color={AVATAR_INK}>
                J
              </T>
            </View>
            <T size={15} w={600}>
              Juan le paga{' '}
              <T display w={700} size={15}>
                $ 15.000
              </T>{' '}
              a Sofía
            </T>
          </View>
          <View style={{ alignSelf: 'flex-end', transform: [{ rotate: '1.5deg' }], flexDirection: 'row', alignItems: 'baseline', gap: 8, backgroundColor: c.posSoft, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 16 }}>
            <T size={13} w={700} color={c.pos}>
              Te deben
            </T>
            <T display w={700} size={24} color={c.pos}>
              $ 8.000
            </T>
          </View>
        </View>
        <T display w={700} size={42} style={{ lineHeight: 44 }}>
          Dividí los gastos sin hacer cuentas.
        </T>
        <T size={17} color={c.ink2} style={{ lineHeight: 25 }}>
          Cargás lo que pagaste y la app calcula quién le debe a quién. Gratis y sin límites.
        </T>
      </View>
    </Screen>
  );
}
