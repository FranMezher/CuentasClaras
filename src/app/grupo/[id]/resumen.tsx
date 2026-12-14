// 10 · Resumen: total gastado, cuánto consumió cada uno y lo que queda por saldar.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Share, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Btn, Header, IconBtn, Screen, T, isIOS } from '@/components/ui';
import { dateRange, money } from '@/lib/format';
import { transfersOf } from '@/state/derived';
import { ME, fullName, useGroup, useStore } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

export default function Summary() {
  const { c } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const { profile } = useStore();
  if (!group) return <Redirect href="/grupos" />;

  const cur = group.baseCurrency;
  const n = group.members.length;
  const cons: Record<string, number> = {};
  const paid: Record<string, number> = {};
  let total = 0;
  for (const e of group.expenses) {
    for (const k in e.split) {
      cons[k] = (cons[k] ?? 0) + e.split[k];
      total += e.split[k];
    }
    for (const k in e.payers) paid[k] = (paid[k] ?? 0) + e.payers[k];
  }
  const maxC = Math.max(1, ...Object.values(cons));
  const tr = transfersOf(group);
  const pending = tr.reduce((s, t) => s + t.amount, 0);
  const dates = group.startsOn && group.endsOn ? dateRange(group.startsOn, group.endsOn) : `${n} ${n === 1 ? 'persona' : 'personas'}`;
  const count = group.expenses.length;

  const share = () =>
    Share.share({
      message: [
        `${group.emoji} ${group.name} · ${dates}`,
        `Total gastado: ${money(total, cur)} (${money(n ? Math.round(total / n) : 0, cur)} por persona)`,
        ...group.members.map((m) => `${fullName(m, profile)}: ${money(cons[m.id] ?? 0, cur)}`),
        pending ? `Quedó por saldar: ${money(pending, cur)}` : 'Todo saldado.',
      ].join('\n'),
    }).catch(() => {});

  return (
    <Screen
      header={<Header title={isIOS ? 'Resumen' : 'Resumen del grupo'} back={group.name} right={<IconBtn icon={isIOS ? 'ios_share' : 'share'} label="Compartir" color={isIOS ? c.brand : c.ink} onPress={share} />} />}
      contentStyle={{ gap: 22, paddingTop: 4 }}>
      <View style={{ padding: 20, borderRadius: 24, backgroundColor: c.brand, gap: 2 }}>
        <T size={15} w={650} color={c.brandInk}>
          {group.emoji} {group.name} · {dates}
        </T>
        <T size={14} w={600} color={c.brandInk} style={{ marginTop: 16 }}>
          Total gastado
        </T>
        <T display w={700} size={46} color={c.brandInk} style={{ lineHeight: 50 }}>
          {money(total, cur)}
        </T>
        <T size={14} color={c.brandInk} style={{ marginTop: 4 }}>
          {count} {count === 1 ? 'gasto' : 'gastos'} · {n} personas · {money(n ? Math.round(total / n) : 0, cur)} por persona
        </T>
      </View>

      <View style={{ gap: 8 }}>
        <View style={{ paddingHorizontal: 4 }}>
          <T size={17} w={700}>
            Cuánto gastó cada uno
          </T>
          <T size={13} color={c.ink2} style={{ marginTop: 2 }}>
            Lo que le tocó a cada persona, sin importar quién pagó.
          </T>
        </View>
        <View style={{ gap: 14, padding: 16, borderRadius: 20, backgroundColor: c.surface }}>
          {group.members.map((m) => {
            const name = fullName(m, profile);
            return (
              <View key={m.id} style={{ gap: 6 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <Avatar name={name} hue={m.hue} size={30} />
                  <T size={15} w={650} style={{ flex: 1 }}>
                    {m.id === ME ? 'Vos' : name}
                  </T>
                  <T display w={700} size={17}>
                    {money(cons[m.id] ?? 0, cur)}
                  </T>
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: c.surface2, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${Math.round(((cons[m.id] ?? 0) / maxC) * 100)}%`, borderRadius: 4, backgroundColor: c.brand }} />
                </View>
                <T size={12} color={c.ink2}>
                  Pagó {money(paid[m.id] ?? 0, cur)}
                </T>
              </View>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 12, padding: 16, borderRadius: 20, backgroundColor: c.surface }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: pending ? c.surface2 : c.posSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={pending ? 'hourglass_top' : 'check'} size={22} color={pending ? c.ink : c.pos} />
          </View>
          <View style={{ flex: 1 }}>
            <T size={13} w={700} color={c.ink2}>
              Quedó por saldar
            </T>
            <T display w={700} size={24} color={pending ? c.ink : c.pos}>
              {pending ? money(pending, cur) : 'Nada'}
            </T>
            <T size={13} color={c.ink2}>
              {pending ? `En ${tr.length} ${tr.length === 1 ? 'pago' : 'pagos'} entre el grupo` : 'Todo saldado, nadie debe nada.'}
            </T>
          </View>
        </View>
        <Btn label="Ver balances" variant="soft" height={44} onPress={() => router.push({ pathname: '/grupo/[id]/balances', params: { id: group.id } })} />
      </View>
    </Screen>
  );
}
