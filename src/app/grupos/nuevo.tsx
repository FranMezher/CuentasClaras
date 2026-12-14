// 03 · Crear grupo.
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Btn, FieldError, Header, IconBtn, Screen, SectionLabel, Segmented, Switch, T, isIOS } from '@/components/ui';
import { addDays, shortDay, today, type Currency } from '@/lib/format';
import { useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const EMOJIS = ['🏔️', '🏖️', '🍖', '🏠', '🍻', '✈️', '⛺'];

function DateStepper({ label, value, onChange, min }: { label: string; value: string; onChange: (v: string) => void; min?: string }) {
  const { c } = useAppTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.surface, paddingVertical: 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
      <IconBtn icon="chevron_left" label={`${label}: un día antes`} onPress={() => (!min || value > min) && onChange(addDays(value, -1))} color={c.ink2} size={36} />
      <View style={{ flex: 1, alignItems: 'center' }}>
        <T size={12} color={c.ink2}>
          {label}
        </T>
        <T size={16} w={650}>
          {shortDay(value, '')}
        </T>
      </View>
      <IconBtn icon="chevron_right" label={`${label}: un día después`} onPress={() => onChange(addDays(value, 1))} color={c.ink2} size={36} />
    </View>
  );
}

export default function NewGroup() {
  const { c } = useAppTheme();
  const { createGroup, flash } = useStore();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState(EMOJIS[0]);
  const [cur, setCur] = useState<Currency>('ARS');
  const [withDates, setWithDates] = useState(false);
  const [from, setFrom] = useState(today());
  const [to, setTo] = useState(addDays(today(), 6));
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const err = tried && !name.trim();

  const submit = async () => {
    if (!name.trim()) {
      setTried(true);
      return;
    }
    setBusy(true);
    try {
      const id = await createGroup({
        name: name.trim(),
        emoji,
        baseCurrency: cur,
        startsOn: withDates ? from : null,
        endsOn: withDates ? (to < from ? from : to) : null,
      });
      flash('Grupo creado');
      router.replace({ pathname: '/grupo/[id]/invitar', params: { id } });
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Algo salió mal. Probá de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen
      topInset={!isIOS}
      header={<Header title="Nuevo grupo" close />}
      footer={<Btn label={busy ? 'Creando…' : 'Crear grupo'} disabled={busy} onPress={submit} />}
      contentStyle={{ gap: 22, paddingTop: 8 }}>
      <View style={{ alignItems: 'center', gap: 14 }}>
        <View style={{ width: 88, height: 88, borderRadius: 26, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <T size={48} style={{ lineHeight: 60 }}>
            {emoji}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>
          {EMOJIS.map((e) => (
            <Pressable
              key={e}
              accessibilityRole="button"
              accessibilityState={{ selected: e === emoji }}
              onPress={() => setEmoji(e)}
              style={{ width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: e === emoji ? c.brand : 'transparent', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
              <T size={22}>{e}</T>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <SectionLabel>Nombre del grupo</SectionLabel>
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Ej: Bariloche, Asado del sábado"
          placeholderTextColor={c.ink2}
          autoFocus
          returnKeyType="done"
          onSubmitEditing={submit}
          style={{ height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: err ? c.neg : c.line, backgroundColor: c.surface, paddingHorizontal: 16, fontSize: 17, color: c.ink, fontFamily: fonts.regular }}
        />
        {err && <FieldError>Ponele un nombre al grupo.</FieldError>}
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>Moneda base</SectionLabel>
        <Segmented
          options={[
            ['ARS', '$ ARS'],
            ['USD', 'US$'],
            ['CLP', 'CLP$'],
            ['BRL', 'R$'],
          ]}
          value={cur}
          onChange={setCur}
        />
        <T size={13} color={c.ink2} style={{ paddingLeft: 4, lineHeight: 18 }}>
          Los balances se calculan en esta moneda. Igual podés cargar gastos en dólares o en la moneda del lugar.
        </T>
      </View>

      <View style={{ borderRadius: 16, backgroundColor: c.surface, overflow: 'hidden' }}>
        <Pressable
          accessibilityRole="switch"
          accessibilityState={{ checked: withDates }}
          onPress={() => setWithDates(!withDates)}
          style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 54, paddingHorizontal: 16 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
            <T size={17}>Fechas del viaje</T>
            <T size={13} color={c.ink2}>
              Opcional
            </T>
          </View>
          <Switch on={withDates} />
        </Pressable>
        {withDates && (
          <View style={{ flexDirection: 'row', gap: 1, backgroundColor: c.line, borderTopWidth: 1, borderTopColor: c.line }}>
            <DateStepper label="Desde" value={from} onChange={(v) => { setFrom(v); if (to < v) setTo(v); }} />
            <DateStepper label="Hasta" value={to} min={from} onChange={setTo} />
          </View>
        )}
      </View>
      {withDates && (
        <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingLeft: 4, marginTop: -12 }}>
          <Icon name="info" size={16} color={c.ink2} />
          <T size={12} color={c.ink2}>
            Tocá las flechas para mover cada fecha.
          </T>
        </View>
      )}
    </Screen>
  );
}
