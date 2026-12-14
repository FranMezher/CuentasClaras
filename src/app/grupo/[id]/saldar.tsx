// 09 · Saldar deuda: copiar el alias, transferir y registrar el pago (total o parcial).
import * as Clipboard from 'expo-clipboard';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Platform, TextInput, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Btn, FieldError, Header, Note, Screen, Segmented, T, isIOS } from '@/components/ui';
import { CURRENCY_SYMBOL, centsToStr, cleanAmountInput, money, parseCents, today } from '@/lib/format';
import { transfersOf } from '@/state/derived';
import { ME, fullName, shortName, useGroup, useStore } from '@/state/store';
import { fonts, useAppTheme } from '@/theme/theme';

const mono = Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, Menlo, monospace' });

export default function Settle() {
  const { c } = useAppTheme();
  const { id, de, a } = useLocalSearchParams<{ id: string; de: string; a: string }>();
  const group = useGroup(id);
  const { profile, addSettlement, flash } = useStore();
  const debt = group ? transfersOf(group).find((t) => t.from === de && t.to === a) : undefined;
  const to = group?.members.find((m) => m.id === a);
  const alias = a === ME ? profile.alias : to?.alias;

  const [amtStr, setAmtStr] = useState(debt ? centsToStr(debt.amount) : '');
  const [method, setMethod] = useState<'transfer' | 'cash'>(alias ? 'transfer' : 'cash');
  const [copied, setCopied] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!group || !debt || !to) return <Redirect href="/grupos" />;
  const from = group.members.find((m) => m.id === de)!;
  const cur = group.baseCurrency;
  const amt = parseCents(amtStr);
  const err = tried ? (!amt ? 'Ingresá cuánto pagaste.' : amt > debt.amount ? `No puede superar la deuda de ${money(debt.amount, cur)}.` : null) : null;
  const title = de === ME ? `Vos le pagás a ${shortName(to)}` : a === ME ? `${shortName(from)} te paga` : `${shortName(from)} le paga a ${shortName(to)}`;
  const toName = a === ME ? 'vos' : shortName(to);

  const copy = async () => {
    if (!alias) return;
    await Clipboard.setStringAsync(alias);
    setCopied(true);
    flash('Alias copiado');
  };
  const register = async () => {
    if (!amt || amt > debt.amount) {
      setTried(true);
      return;
    }
    setBusy(true);
    try {
      await addSettlement(group.id, { from: debt.from, to: debt.to, amount: amt, method, paidOn: today() });
      flash('Pago registrado');
      router.back();
    } catch (e) {
      flash(e instanceof Error ? e.message : 'Algo salió mal. Probá de nuevo.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen topInset={!isIOS} header={<Header title="Saldar deuda" close />} footer={<Btn label={busy ? 'Registrando…' : 'Registrar pago'} disabled={busy} onPress={register} />} contentStyle={{ gap: 18, paddingTop: 8 }}>
      <View style={{ alignItems: 'center', gap: 8, paddingTop: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={fullName(from, profile)} hue={from.hue} size={56} />
          <Icon name="arrow_forward" size={26} color={c.ink2} />
          <Avatar name={fullName(to, profile)} hue={to.hue} size={56} />
        </View>
        <T size={17} w={650} style={{ marginTop: 4 }}>
          {title}
        </T>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <T display w={600} size={28} color={c.ink2}>
            {CURRENCY_SYMBOL[cur]}
          </T>
          <TextInput
            value={amtStr}
            onChangeText={(t) => setAmtStr(cleanAmountInput(t))}
            keyboardType="decimal-pad"
            accessibilityLabel="Monto a pagar"
            selectionColor={c.brand}
            style={{ minWidth: 60, maxWidth: 280, fontSize: 52, fontFamily: fonts.display, color: c.ink, padding: 0, borderBottomWidth: 2, borderStyle: 'dashed', borderBottomColor: c.line }}
          />
        </View>
        <T size={14} color={c.ink2} style={{ textAlign: 'center' }}>
          {amt > 0 && amt < debt.amount ? `Pago parcial. Quedan ${money(debt.amount - amt, cur)} pendientes.` : `Deuda total: ${money(debt.amount, cur)}. Podés pagar una parte.`}
        </T>
        {err && <FieldError>{err}</FieldError>}
      </View>

      <Segmented
        options={[
          ['transfer', 'Transferencia'],
          ['cash', 'Efectivo'],
        ]}
        value={method}
        onChange={setMethod}
      />

      {method === 'transfer' && alias ? (
        <View style={{ padding: 16, borderRadius: 20, backgroundColor: c.surface, gap: 10 }}>
          <T size={13} w={700} color={c.ink2}>
            Alias de {toName}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <T size={19} w={600} style={{ flex: 1, fontFamily: mono }}>
              {alias}
            </T>
            <Btn label={copied ? 'Copiado' : 'Copiar'} icon={copied ? 'check' : 'content_copy'} variant={copied ? 'surface' : 'primary'} height={44} onPress={copy} style={copied ? { backgroundColor: c.posSoft } : undefined} />
          </View>
          <T size={13} color={c.ink2} style={{ lineHeight: 18 }}>
            Copiá el alias, transferí desde tu banco o billetera y volvé para registrar el pago.
          </T>
        </View>
      ) : method === 'transfer' ? (
        <Note kind="warn" icon="info" style={{ padding: 14, borderRadius: 16 }}>
          {a === ME ? 'Todavía no cargaste tu alias. Agregalo en tu perfil o cobrá en efectivo.' : `${shortName(to)} no tiene alias cargado. Pedile los datos o pagale en efectivo.`}
        </Note>
      ) : (
        <Note kind="plain" icon="payments" style={{ padding: 14, borderRadius: 16 }}>
          Registrá el pago cuando le des la plata en mano.
        </Note>
      )}
    </Screen>
  );
}
