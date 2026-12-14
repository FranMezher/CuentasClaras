// 11 · Perfil: nombre, alias para cobrar, moneda preferida y apariencia.
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { Platform, Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';

import { Avatar, Btn, IconBtn, List, SectionLabel, Screen, Segmented, T } from '@/components/ui';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });

export default function Profile() {
  const { c } = useAppTheme();
  const { profile, updateProfile, signOut, flash, email, mode } = useStore();
  const input = { height: 30, fontSize: 17, padding: 0, color: c.ink, fontFamily: fonts.regular } as const;

  const copy = async () => {
    if (!profile.alias) {
      flash('Primero cargá tu alias');
      return;
    }
    await Clipboard.setStringAsync(profile.alias);
    flash('Alias copiado');
  };

  return (
    <Screen contentStyle={{ gap: 20 }}>
      <T display w={700} size={34} style={{ paddingTop: 8, paddingHorizontal: 4 }}>
        Perfil
      </T>
      <View style={{ alignItems: 'center', paddingTop: 8 }}>
        <Avatar name={profile.name || 'Vos'} hue={255} size={96} />
        {!!profile.username && (
          <T size={15} w={650} color={c.ink2} style={{ marginTop: 8 }}>
            @{profile.username}
          </T>
        )}
      </View>

      <List>
        <View style={{ paddingVertical: 10, paddingHorizontal: 16, backgroundColor: c.surface, gap: 2 }}>
          <T size={12} w={650} color={c.ink2}>
            Nombre
          </T>
          <TextInput
            value={profile.name}
            onChangeText={(name) => updateProfile({ name })}
            placeholder="Tu nombre"
            placeholderTextColor={c.ink2}
            autoComplete="name"
            style={input}
          />
        </View>
        {!!email && (
          <View style={{ paddingVertical: 10, paddingHorizontal: 16, backgroundColor: c.surface, gap: 2 }}>
            <T size={12} w={650} color={c.ink2}>
              Email
            </T>
            <T size={17} color={c.ink2} style={{ lineHeight: 30 }}>
              {email}
            </T>
          </View>
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingLeft: 16, paddingRight: 8, backgroundColor: c.surface }}>
          <View style={{ flex: 1, gap: 2 }}>
            <T size={12} w={650} color={c.ink2}>
              Alias para cobrar
            </T>
            <TextInput
              value={profile.alias}
              onChangeText={(t) => updateProfile({ alias: t.replace(/\s/g, '') })}
              placeholder="tu.alias.banco"
              placeholderTextColor={c.ink2}
              autoCapitalize="none"
              autoCorrect={false}
              style={[input, { fontFamily: mono }]}
            />
          </View>
          <IconBtn icon="content_copy" label="Copiar alias" onPress={copy} bg={c.surface2} />
        </View>
      </List>

      <View style={{ gap: 8 }}>
        <SectionLabel>Moneda preferida</SectionLabel>
        <Segmented
          options={[
            ['ARS', 'Pesos (ARS)'],
            ['USD', 'Dólares (USD)'],
          ]}
          value={profile.preferredCurrency}
          onChange={(v) => updateProfile({ preferredCurrency: v })}
        />
        <T size={12} color={c.ink2} style={{ paddingLeft: 4 }}>
          El total de Inicio se muestra en esta moneda.
        </T>
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>Apariencia</SectionLabel>
        <Segmented
          options={[
            ['system', 'Automática'],
            ['light', 'Claro'],
            ['dark', 'Oscuro'],
          ]}
          value={profile.theme}
          onChange={(v) => updateProfile({ theme: v })}
        />
      </View>

      {mode === 'supabase' && (
        <Pressable
          accessibilityRole="button"
          onPress={() => router.push('/integraciones')}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: 16, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1 })}>
          <Icon name="swap_horiz" size={22} color={c.ink2} />
          <View style={{ flex: 1 }}>
            <T size={16} w={600}>
              Integraciones (API)
            </T>
            <T size={13} color={c.ink2}>
              Cargá gastos desde planillas, bots o scripts
            </T>
          </View>
          <Icon name="chevron_right" size={20} color={c.ink2} />
        </Pressable>
      )}

      <Btn
        label="Cerrar sesión"
        icon="logout"
        variant="danger"
        height={52}
        onPress={async () => {
          await signOut();
          router.replace('/');
        }}
        style={{ borderRadius: 16 }}
      />
      <T size={12} color={c.ink2} style={{ textAlign: 'center' }}>
        Cuentas Claras 1.0 · Gratis y sin límites
      </T>
    </Screen>
  );
}
