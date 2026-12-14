// 01 · Bienvenida e ingreso.
// El ingreso real (email, Google y Apple con Supabase) es la etapa 2 del plan;
// por ahora los tres botones entran directo a la app.
import { Redirect, router } from 'expo-router';
import { View } from 'react-native';

import { Btn, Logo, Screen, T, shadow } from '@/components/ui';
import { useStore } from '@/state/store';
import { AVATAR_INK, avatarColor, useAppTheme } from '@/theme/theme';

export default function Welcome() {
  const { c } = useAppTheme();
  const { signedIn, signIn } = useStore();
  if (signedIn) return <Redirect href="/grupos" />;

  const enter = () => {
    signIn();
    router.replace('/grupos');
  };

  return (
    <Screen
      scroll={false}
      contentStyle={{ paddingHorizontal: 24, paddingTop: 16, maxWidth: 460 }}
      footer={
        <View style={{ gap: 10, maxWidth: 412, width: '100%', alignSelf: 'center' }}>
          <Btn label="Continuar con Apple" variant="ink" height={52} onPress={enter} />
          <Btn label="Continuar con Google" variant="surface" height={52} onPress={enter} style={{ borderWidth: 1.5, borderColor: c.line }} />
          <Btn label="Entrar con email" variant="ghost" height={52} onPress={enter} />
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
