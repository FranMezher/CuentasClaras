// 04 · Invitar al grupo: link para compartir y sumar gente sin cuenta.
import * as Clipboard from 'expo-clipboard';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, TextInput, View } from 'react-native';

import { Avatar, Btn, Header, List, Row, Screen, SectionLabel, T, isIOS } from '@/components/ui';
import { inviteUrl } from '@/lib/links';
import { ME, fullName, useGroup, useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });

export default function Invite() {
  const { c } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const { addGuest, flash, profile, mode } = useStore();
  const [guest, setGuest] = useState('');
  if (!group) return <Redirect href="/grupos" />;

  const url = inviteUrl(group.inviteCode);
  const add = async () => {
    const name = guest.trim();
    if (!name) {
      flash('Escribí un nombre');
      return;
    }
    if (group.members.some((m) => m.id !== ME && m.name.toLowerCase() === name.toLowerCase())) {
      flash(`${name} ya está en el grupo`);
      return;
    }
    try {
      await addGuest(group.id, name);
      setGuest('');
      flash(`${name} se sumó sin cuenta`);
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Algo salió mal. Probá de nuevo.', 'error');
    }
  };
  const copy = async () => {
    await Clipboard.setStringAsync(url);
    flash('Link copiado');
  };
  const share = () => Share.share({ message: `Sumate a ${group.emoji} ${group.name} en Cuentas Claras: ${url}` }).catch(() => {});

  return (
    <Screen
      header={<Header title="Invitar" back={group.name} />}
      footer={<Btn label="Ir al grupo" variant="ink" onPress={() => router.replace({ pathname: '/grupo/[id]', params: { id: group.id } })} />}
      contentStyle={{ gap: 22, paddingTop: 4 }}>
      <View style={{ alignItems: 'center', gap: 14, paddingTop: 20, paddingHorizontal: 16, paddingBottom: 16, borderRadius: 22, backgroundColor: c.surface }}>
        <View style={{ alignItems: 'center' }}>
          <T display w={700} size={22} style={{ textAlign: 'center' }}>
            Sumá gente a {group.emoji} {group.name}
          </T>
          <T size={14} color={c.ink2} style={{ marginTop: 4, textAlign: 'center' }}>
            Mandales el link para que se unan.
          </T>
          {mode === 'local' && (
            <T size={12} color={c.warn} style={{ marginTop: 6, textAlign: 'center' }}>
              Modo local: el link funciona cuando la app esté conectada a Supabase.
            </T>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, width: '100%', backgroundColor: c.surface2, borderRadius: 12, padding: 4, paddingLeft: 14 }}>
          <T size={14} numberOfLines={1} style={{ flex: 1, fontFamily: mono }}>
            {url.replace(/^https?:\/\//, '')}
          </T>
          <Btn label="Copiar" icon="content_copy" variant="surface" height={44} onPress={copy} style={{ borderRadius: 9, paddingHorizontal: 12 }} />
        </View>
        <Btn label="Compartir invitación" icon={isIOS ? 'ios_share' : 'share'} height={50} onPress={share} style={{ width: '100%' }} />
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>Sumar a alguien sin cuenta</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput
            value={guest}
            onChangeText={setGuest}
            onSubmitEditing={add}
            returnKeyType="done"
            placeholder="Nombre, ej. Lucía"
            placeholderTextColor={c.ink2}
            style={{ flex: 1, minWidth: 0, height: 48, borderRadius: 12, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface, paddingHorizontal: 14, fontSize: 16, color: c.ink, fontFamily: fonts.regular }}
          />
          <Btn label="Agregar" variant="soft" height={48} onPress={add} />
        </View>
        <T size={13} color={c.ink2} style={{ paddingLeft: 4, lineHeight: 18 }}>
          Aparece en los gastos aunque no tenga la app. Si después se la baja, se queda con su lugar.
        </T>
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>En el grupo · {group.members.length}</SectionLabel>
        <List>
          {group.members.map((m) => {
            const me = m.id === ME;
            const [bg, fg, tag] = me ? [c.brandSoft, c.brand, 'Admin'] : m.guest ? [c.warnSoft, c.warn, 'Sin cuenta'] : [c.surface2, c.ink2, 'Con cuenta'];
            const name = fullName(m, profile);
            return (
              <Row key={m.id}>
                <Avatar name={name} hue={m.hue} />
                <T size={15} w={650} style={{ flex: 1 }}>
                  {me ? `${name} (vos)` : name}
                </T>
                <View style={{ paddingVertical: 4, paddingHorizontal: 8, borderRadius: 8, backgroundColor: bg }}>
                  <T size={12} w={700} color={fg}>
                    {tag}
                  </T>
                </View>
              </Row>
            );
          })}
        </List>
      </View>
    </Screen>
  );
}
