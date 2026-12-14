// Integraciones: tokens personales para la API pública (docs/api.md).
import * as Clipboard from 'expo-clipboard';
import { useEffect, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Btn, FieldError, Header, List, Note, Row, Screen, SectionLabel, T } from '@/components/ui';
import { WEB_URL } from '@/lib/links';
import { supabase } from '@/lib/supabase';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

type Token = { id: string; name: string; prefix: string; scopes: string[]; last_used_at: string | null; created_at: string };
const SCOPES: [string, string][] = [
  ['groups:read', 'Ver grupos y miembros'],
  ['expenses:read', 'Ver gastos y balances'],
  ['expenses:write', 'Cargar y borrar gastos'],
  ['settlements:write', 'Registrar pagos'],
];
const API_URL = `${process.env.EXPO_PUBLIC_SUPABASE_URL ?? ''}/functions/v1/api/v1`;

export default function Integrations() {
  const { c } = useAppTheme();
  const { flash } = useStore();
  const [tokens, setTokens] = useState<Token[]>([]);
  const [name, setName] = useState('');
  const [scopes, setScopes] = useState<string[]>(['groups:read', 'expenses:read', 'expenses:write']);
  const [created, setCreated] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [version, setVersion] = useState(0);
  const load = () => setVersion((v) => v + 1);
  useEffect(() => {
    supabase!
      .from('api_tokens')
      .select('id, name, prefix, scopes, last_used_at, created_at')
      .is('revoked_at', null)
      .order('created_at', { ascending: false })
      .then(({ data }) => setTokens((data as Token[]) ?? []));
  }, [version]);

  const create = async () => {
    setError(null);
    const { data, error: e } = await supabase!.rpc('create_api_token', { p_name: name.trim(), p_scopes: scopes });
    if (e) return setError(e.message);
    setCreated((data as { token: string }).token);
    setName('');
    load();
  };
  const revoke = async (id: string) => {
    const { error: e } = await supabase!.rpc('revoke_api_token', { p_id: id });
    if (e) flash(e.message, 'error');
    else {
      flash('Token revocado');
      load();
    }
  };
  const copy = async (text: string, msg: string) => {
    await Clipboard.setStringAsync(text);
    flash(msg);
  };

  return (
    <Screen header={<Header title="Integraciones" back="Perfil" />} contentStyle={{ gap: 22, paddingTop: 8 }}>
      <T size={15} color={c.ink2} style={{ lineHeight: 21 }}>
        Con un token podés cargar gastos desde una planilla, un bot o un script, sin abrir la app. Guía y ejemplos en {WEB_URL.replace('https://', '')}/api.
      </T>

      {created && (
        <View style={{ gap: 10, padding: 16, borderRadius: 20, backgroundColor: c.surface, borderWidth: 1.5, borderColor: c.brand }}>
          <T size={15} w={700}>
            Copiá el token ahora: no lo vas a poder ver de nuevo.
          </T>
          <T size={13} selectable style={{ fontFamily: fonts.semibold }}>
            {created}
          </T>
          <Btn label="Copiar token" icon="content_copy" height={44} onPress={() => copy(created, 'Token copiado')} />
          <Btn label="Listo" variant="ghost" height={40} onPress={() => setCreated(null)} />
        </View>
      )}

      <View style={{ gap: 8 }}>
        <SectionLabel>Nuevo token</SectionLabel>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Nombre, ej. Planilla de gastos"
          placeholderTextColor={c.ink2}
          maxLength={60}
          style={{ height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 17, color: c.ink, fontFamily: fonts.regular }}
        />
        <List>
          {SCOPES.map(([id, label]) => {
            const on = scopes.includes(id);
            return (
              <Pressable
                key={id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                onPress={() => setScopes((s) => (on ? s.filter((x) => x !== id) : [...s, id]))}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14, backgroundColor: c.surface }}>
                <Icon name={on ? 'check_circle' : 'radio_button_unchecked'} size={24} color={on ? c.brand : c.ink2} />
                <View style={{ flex: 1 }}>
                  <T size={15} w={600}>
                    {label}
                  </T>
                  <T size={12} color={c.ink2}>
                    {id}
                  </T>
                </View>
              </Pressable>
            );
          })}
        </List>
        {error && <FieldError>{error}</FieldError>}
        <Btn label="Crear token" onPress={create} disabled={!name.trim() || !scopes.length} style={!name.trim() || !scopes.length ? { opacity: 0.5 } : undefined} />
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>Tokens activos · {tokens.length}</SectionLabel>
        {tokens.length ? (
          <List>
            {tokens.map((t) => (
              <Row key={t.id}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <T size={15} w={650}>
                    {t.name}
                  </T>
                  <T size={12} color={c.ink2} numberOfLines={1}>
                    {t.prefix}… · {t.last_used_at ? `usado ${new Date(t.last_used_at).toLocaleDateString()}` : 'sin usar'}
                  </T>
                </View>
                <Btn label="Revocar" variant="danger" height={40} onPress={() => revoke(t.id)} style={{ backgroundColor: c.negSoft }} />
              </Row>
            ))}
          </List>
        ) : (
          <T size={14} color={c.ink2} style={{ paddingLeft: 4 }}>
            Todavía no creaste ninguno.
          </T>
        )}
      </View>

      <Note kind="plain" icon="info">
        {`URL de la API: ${API_URL}\nMandá el token en el encabezado Authorization: Bearer <token>.`}
      </Note>
      <Btn label="Copiar URL de la API" variant="gray" height={44} onPress={() => copy(API_URL, 'URL copiada')} />
    </Screen>
  );
}
