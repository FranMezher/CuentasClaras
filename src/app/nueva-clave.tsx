// Elegir una contraseña nueva, al volver del link de "Me olvidé la contraseña".
// En la web, Supabase lee el link solo (detectSessionInUrl); en el teléfono llega ?code=... y se canjea acá.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { TextInput } from 'react-native';

import { Btn, FieldError, Header, Note, Screen, T, isIOS } from '@/components/ui';
import { MIN_PASSWORD, exchangeLinkCode, updatePassword } from '@/lib/auth';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

export default function NewPassword() {
  const { c } = useAppTheme();
  const { signedIn, flash, mode } = useStore();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const [exchanging, setExchanging] = useState(!!code && mode === 'supabase');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!exchanging || !code) return;
    let alive = true;
    exchangeLinkCode(code)
      .catch((e: unknown) => alive && setError(e instanceof Error ? e.message : 'No pudimos abrir el link.'))
      .finally(() => alive && setExchanging(false));
    return () => {
      alive = false;
    };
  }, [exchanging, code]);

  if (mode === 'local') return <Redirect href="/" />;

  const save = async () => {
    if (busy) return;
    if (password.length < MIN_PASSWORD) return setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.`);
    setBusy(true);
    setError(null);
    try {
      await updatePassword(password);
      flash('Listo, cambiaste tu contraseña');
      router.replace('/grupos');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No pudimos cambiar la contraseña.');
    } finally {
      setBusy(false);
    }
  };

  if (exchanging) {
    return (
      <Screen topInset={!isIOS} header={<Header title="Contraseña nueva" />} contentStyle={{ paddingTop: 24 }}>
        <T size={16} color={c.ink2}>
          Un momento…
        </T>
      </Screen>
    );
  }

  if (!signedIn) {
    return (
      <Screen
        topInset={!isIOS}
        header={<Header title="Contraseña nueva" />}
        contentStyle={{ gap: 16, paddingTop: 16 }}
        footer={<Btn label="Pedir otro link" onPress={() => router.replace({ pathname: '/ingresar', params: { modo: 'olvide' } })} />}>
        <Note kind="warn" icon="error">
          {error ?? 'El link venció o ya se usó. Pedí uno nuevo y abrilo desde este mismo dispositivo.'}
        </Note>
      </Screen>
    );
  }

  return (
    <Screen topInset={!isIOS} header={<Header title="Contraseña nueva" />} footer={<Btn label={busy ? 'Guardando…' : 'Guardar contraseña'} disabled={busy} onPress={save} />} contentStyle={{ gap: 16, paddingTop: 16 }}>
      <T size={16} color={c.ink2} style={{ lineHeight: 22 }}>
        Elegí una contraseña nueva para tu cuenta.
      </T>
      <TextInput
        value={password}
        onChangeText={setPassword}
        placeholder={`Al menos ${MIN_PASSWORD} caracteres`}
        placeholderTextColor={c.ink2}
        secureTextEntry
        autoCapitalize="none"
        autoComplete="new-password"
        textContentType="newPassword"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={save}
        style={{ height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: error ? c.neg : c.line, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 17, color: c.ink, fontFamily: fonts.regular }}
      />
      {error && <FieldError>{error}</FieldError>}
    </Screen>
  );
}
