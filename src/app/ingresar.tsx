// Registro corto (email, usuario y contraseña), ingreso y "me olvidé la contraseña".
// Se abre con ?modo=crear o ?modo=entrar desde la bienvenida.
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';

import { Btn, FieldError, Header, Note, Screen, Segmented, T, isIOS } from '@/components/ui';
import { MIN_PASSWORD, USERNAME, sendPasswordReset, signInWithPassword, signUpWithPassword } from '@/lib/auth';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
type Mode = 'crear' | 'entrar' | 'olvide';

function Field({ label, error, ...props }: TextInputProps & { label: string; error?: boolean }) {
  const { c } = useAppTheme();
  return (
    <View style={{ gap: 6 }}>
      <T size={14} w={650} color={c.ink2} style={{ paddingLeft: 4 }}>
        {label}
      </T>
      <TextInput
        placeholderTextColor={c.ink2}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        style={{ height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: error ? c.neg : c.line, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 17, color: c.ink, fontFamily: fonts.regular }}
      />
    </View>
  );
}

export default function EmailSignIn() {
  const { c } = useAppTheme();
  const { flash } = useStore();
  const { modo } = useLocalSearchParams<{ modo?: string }>();
  const [mode, setMode] = useState<Mode>(modo === 'entrar' || modo === 'olvide' ? modo : 'crear');
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ field: 'email' | 'username' | 'password' | null; message: string } | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const e = email.trim().toLowerCase();
  const u = username.trim().toLowerCase();

  const done = () => {
    // La sesión nueva la toma el store; la bienvenida redirige a Grupos.
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Algo salió mal. Probá de nuevo.';
      setError({ field: /usuario/i.test(message) ? 'username' : /contraseña/i.test(message) ? 'password' : /email/i.test(message) ? 'email' : null, message });
    } finally {
      setBusy(false);
    }
  };

  const submit = () => {
    if (busy) return;
    if (!EMAIL.test(e)) return setError({ field: 'email', message: 'Revisá el email.' });
    if (mode === 'olvide') {
      return run(async () => {
        await sendPasswordReset(e);
        setSent(e);
      });
    }
    if (mode === 'crear' && !USERNAME.test(u)) {
      return setError({ field: 'username', message: 'El usuario va de 3 a 20 caracteres: letras, números, punto o guion bajo, sin espacios.' });
    }
    if (password.length < (mode === 'crear' ? MIN_PASSWORD : 1)) {
      return setError({ field: 'password', message: mode === 'crear' ? `La contraseña tiene que tener al menos ${MIN_PASSWORD} caracteres.` : 'Escribí tu contraseña.' });
    }
    return run(async () => {
      if (mode === 'entrar') {
        await signInWithPassword(e, password);
        return done();
      }
      const result = await signUpWithPassword(e, u, password);
      if (result === 'confirm') return setSent(e);
      flash(`¡Bienvenido, ${u}!`);
      done();
    });
  };

  const switchMode = (m: Mode) => {
    setMode(m);
    setError(null);
    setSent(null);
  };

  const title = mode === 'crear' ? 'Crear cuenta' : mode === 'entrar' ? 'Entrar' : 'Recuperar contraseña';
  const action = busy ? 'Un momento…' : mode === 'crear' ? 'Crear cuenta' : mode === 'entrar' ? 'Entrar' : 'Mandarme el link';

  if (sent) {
    return (
      <Screen topInset={!isIOS} header={<Header title={title} close />} contentStyle={{ gap: 16, paddingTop: 16 }} footer={<Btn label="Volver a entrar" variant="soft" onPress={() => switchMode('entrar')} />}>
        <Note kind="pos" icon="check_circle">
          {mode === 'olvide'
            ? `Si ${sent} tiene una cuenta, te llega un mail con un link para elegir una contraseña nueva. Abrilo desde este mismo dispositivo.`
            : `Te mandamos un mail a ${sent} para confirmar la cuenta. Tocá el link y después entrá con tu contraseña.`}
        </Note>
      </Screen>
    );
  }

  return (
    <Screen topInset={!isIOS} header={<Header title={title} close />} footer={<Btn label={action} disabled={busy} onPress={submit} />} contentStyle={{ gap: 16, paddingTop: 16 }}>
      {mode !== 'olvide' && (
        <Segmented<Mode>
          options={[
            ['crear', 'Crear cuenta'],
            ['entrar', 'Ya tengo cuenta'],
          ]}
          value={mode}
          onChange={switchMode}
        />
      )}
      {mode === 'olvide' && (
        <T size={16} color={c.ink2} style={{ lineHeight: 22 }}>
          Escribí tu email y te mandamos un link para elegir una contraseña nueva.
        </T>
      )}

      <Field
        label="Email"
        value={email}
        onChangeText={setEmail}
        placeholder="tu@email.com"
        autoComplete="email"
        textContentType="emailAddress"
        keyboardType="email-address"
        returnKeyType={mode === 'olvide' ? 'send' : 'next'}
        onSubmitEditing={mode === 'olvide' ? submit : undefined}
        error={error?.field === 'email'}
      />
      {mode === 'crear' && (
        <Field
          label="Usuario"
          value={username}
          onChangeText={(t) => setUsername(t.replace(/\s/g, '').toLowerCase())}
          placeholder="martin.rios"
          autoComplete="username-new"
          textContentType="username"
          maxLength={20}
          returnKeyType="next"
          error={error?.field === 'username'}
        />
      )}
      {mode !== 'olvide' && (
        <View style={{ gap: 6 }}>
          <Field
            label="Contraseña"
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'crear' ? `Al menos ${MIN_PASSWORD} caracteres` : 'Tu contraseña'}
            secureTextEntry={!showPassword}
            autoComplete={mode === 'crear' ? 'new-password' : 'current-password'}
            textContentType={mode === 'crear' ? 'newPassword' : 'password'}
            returnKeyType="go"
            onSubmitEditing={submit}
            error={error?.field === 'password'}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <Pressable accessibilityRole="button" onPress={() => setShowPassword((v) => !v)} hitSlop={8} style={{ paddingVertical: 8, paddingHorizontal: 4 }}>
              <T size={14} w={650} color={c.brand}>
                {showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              </T>
            </Pressable>
            {mode === 'entrar' && (
              <Pressable accessibilityRole="button" onPress={() => switchMode('olvide')} hitSlop={8} style={{ paddingVertical: 8, paddingHorizontal: 4 }}>
                <T size={14} w={650} color={c.brand}>
                  Me olvidé la contraseña
                </T>
              </Pressable>
            )}
          </View>
        </View>
      )}
      {error && <FieldError>{error.message}</FieldError>}
      {mode === 'olvide' && <Btn label="Volver" variant="ghost" height={44} onPress={() => switchMode('entrar')} />}
    </Screen>
  );
}
