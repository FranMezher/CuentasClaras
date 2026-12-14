// Ingreso con email: se manda un código por mail y se escribe acá.
// (En Supabase, la plantilla "Magic Link" tiene que incluir {{ .Token }}; ver docs/despliegue.md.)
import { router } from 'expo-router';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { Btn, FieldError, Header, Screen, T, isIOS } from '@/components/ui';
import { emailOnlySignIn, sendEmailCode, signInWithEmailOnly, verifyEmailCode } from '@/lib/auth';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function EmailSignIn() {
  const { c } = useAppTheme();
  const { flash } = useStore();
  const [email, setEmail] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = { height: 52, borderRadius: 14, borderWidth: 1.5, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 17, color: c.ink, fontFamily: fonts.regular } as const;

  const send = async () => {
    const e = email.trim().toLowerCase();
    if (!EMAIL.test(e)) return setError('Revisá el email.');
    setBusy(true);
    setError(null);
    if (emailOnlySignIn) {
      try {
        await signInWithEmailOnly(e);
        if (router.canGoBack()) router.back();
      } catch (err) {
        setError(err instanceof Error ? err.message : 'No pudimos entrar.');
      } finally {
        setBusy(false);
      }
      return;
    }
    try {
      await sendEmailCode(e);
      setSentTo(e);
      flash('Te mandamos un código');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos mandar el código.');
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!/^\d{6,10}$/.test(code.trim())) return setError('El código son los números que te llegaron por mail.');
    setBusy(true);
    setError(null);
    try {
      await verifyEmailCode(sentTo!, code.trim());
      // La sesión nueva la toma el store; la bienvenida redirige a Grupos.
      if (router.canGoBack()) router.back();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No pudimos verificar el código.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      topInset={!isIOS}
      header={<Header title="Entrar con email" close />}
      footer={<Btn label={busy ? 'Un momento…' : sentTo || emailOnlySignIn ? 'Entrar' : 'Mandarme un código'} disabled={busy} onPress={sentTo ? verify : send} />}
      contentStyle={{ gap: 16, paddingTop: 16 }}>
      {!sentTo ? (
        <>
          <T size={16} color={c.ink2} style={{ lineHeight: 22 }}>
            {emailOnlySignIn ? 'Modo prueba: entrás solo con el email, sin verificación.' : 'Te mandamos un código de un solo uso. No hace falta contraseña.'}
          </T>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="tu@email.com"
            placeholderTextColor={c.ink2}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            autoFocus
            returnKeyType={emailOnlySignIn ? 'go' : 'send'}
            onSubmitEditing={send}
            style={[input, { borderColor: error ? c.neg : c.line }]}
          />
        </>
      ) : (
        <>
          <T size={16} color={c.ink2} style={{ lineHeight: 22 }}>
            Te mandamos un mail a <T w={700}>{sentTo}</T>.{' '}
            {Platform.OS === 'web' ? 'Tocá el link desde este mismo navegador, o escribí acá el código si el mail lo trae.' : 'Escribí el código que trae.'}
          </T>
          <TextInput
            value={code}
            onChangeText={(t) => setCode(t.replace(/\D/g, ''))}
            placeholder="123456"
            placeholderTextColor={c.ink2}
            keyboardType="number-pad"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            maxLength={10}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={verify}
            style={[input, { borderColor: error ? c.neg : c.line, fontSize: 24, letterSpacing: 6, textAlign: 'center' }]}
          />
          <View style={{ alignItems: 'center' }}>
            <Btn label="Usar otro email" variant="ghost" height={44} onPress={() => (setSentTo(null), setCode(''), setError(null))} />
          </View>
        </>
      )}
      {error && <FieldError>{error}</FieldError>}
    </Screen>
  );
}
