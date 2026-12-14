// 08 · Balances: quién le paga a quién (deudas simplificadas) y cómo está cada uno.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Btn, Header, List, Row, Screen, SectionLabel, T } from '@/components/ui';
import { money } from '@/lib/format';
import { balanceLabel, balancesOf, transfersOf } from '@/state/derived';
import { ME, fullName, shortName, useGroup, useStore } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

export default function Balances() {
  const { c } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const { profile } = useStore();
  if (!group) return <Redirect href="/grupos" />;

  const cur = group.baseCurrency;
  const net = balancesOf(group);
  const tr = transfersOf(group);
  const member = (mid: string) => group.members.find((m) => m.id === mid)!;
  const name = (mid: string) => shortName(member(mid));
  const hasExp = group.expenses.length > 0;

  return (
    <Screen header={<Header title="Balances" back={group.name} />} contentStyle={{ gap: 22 }}>
      {hasExp && !tr.length && (
        <View style={{ alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 12, paddingBottom: 8 }}>
          <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: c.posSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={44} color={c.pos} />
          </View>
          <T display w={700} size={30}>
            Todo saldado
          </T>
          <T size={16} color={c.ink2} style={{ textAlign: 'center', lineHeight: 23, maxWidth: 280 }}>
            Nadie le debe nada a nadie. Las cuentas quedaron claras.
          </T>
          <Btn label="Ver resumen" icon="bar_chart" variant="surface" height={48} style={{ marginTop: 6 }} onPress={() => router.push({ pathname: '/grupo/[id]/resumen', params: { id: group.id } })} />
        </View>
      )}
      {!hasExp && (
        <T size={15} color={c.ink2} style={{ paddingVertical: 40, paddingHorizontal: 12, textAlign: 'center', lineHeight: 22 }}>
          Cuando carguen gastos, acá vas a ver quién le debe a quién.
        </T>
      )}

      {tr.length > 0 && (
        <View style={{ gap: 10 }}>
          <View style={{ paddingTop: 4, paddingHorizontal: 4, paddingBottom: 2 }}>
            <T display w={700} size={28}>
              Quién le paga a quién
            </T>
            <T size={14} color={c.ink2} style={{ marginTop: 6, lineHeight: 19 }}>
              Simplificamos las deudas para que hagan la menor cantidad de transferencias.
            </T>
          </View>
          {tr.map((t) => {
            const mine = t.from === ME;
            const [pre, post] = mine ? ['Vos le pagás', `a ${name(t.to)}`] : t.to === ME ? [`${name(t.from)} te paga`, ''] : [`${name(t.from)} le paga`, `a ${name(t.to)}`];
            const amtColor = mine ? c.neg : t.to === ME ? c.pos : c.ink;
            return (
              <View key={`${t.from}-${t.to}`} style={{ padding: 14, borderRadius: 18, backgroundColor: c.surface, borderWidth: 1.5, borderColor: mine ? c.brand : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Avatar name={fullName(member(t.from), profile)} hue={member(t.from).hue} />
                  <Icon name="arrow_forward" size={16} color={c.ink2} />
                  <Avatar name={fullName(member(t.to), profile)} hue={member(t.to).hue} />
                </View>
                <T size={15} style={{ flex: 1, lineHeight: 20 }}>
                  {pre}{' '}
                  <T display w={700} size={16} color={amtColor}>
                    {money(t.amount, cur)}
                  </T>{' '}
                  {post}
                </T>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push({ pathname: '/grupo/[id]/saldar', params: { id: group.id, de: t.from, a: t.to } })}
                  style={{ height: 44, paddingHorizontal: 14, borderRadius: 12, backgroundColor: mine ? c.brand : c.brandSoft, justifyContent: 'center' }}>
                  <T size={15} w={700} color={mine ? c.brandInk : c.brand}>
                    Saldar
                  </T>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}

      {hasExp && (
        <View style={{ gap: 8 }}>
          <SectionLabel>Cómo está cada uno</SectionLabel>
          <List>
            {group.members.map((m) => {
              const b = balanceLabel(net[m.id] ?? 0, cur, c, m.id !== ME);
              const n = fullName(m, profile);
              return (
                <Row key={m.id}>
                  <Avatar name={n} hue={m.hue} />
                  <View style={{ flex: 1 }}>
                    <T size={15} w={650}>
                      {m.id === ME ? `${n} (vos)` : n}
                    </T>
                    <T size={12} color={c.ink2}>
                      {m.id === ME ? 'Vos' : m.guest ? 'Sin cuenta' : 'Con cuenta'}
                    </T>
                  </View>
                  <View style={{ alignItems: 'flex-end' }}>
                    <T size={12} w={700} color={b.color}>
                      {b.label}
                    </T>
                    {!!b.amt && (
                      <T display w={700} size={16} color={b.color}>
                        {b.amt}
                      </T>
                    )}
                  </View>
                </Row>
              );
            })}
          </List>
        </View>
      )}

      {group.settlements.length > 0 && (
        <View style={{ gap: 8 }}>
          <SectionLabel>Pagos registrados</SectionLabel>
          <List>
            {group.settlements.map((t) => (
              <Row key={t.id} style={{ minHeight: 52 }}>
                <Icon name="payments" size={22} color={c.pos} />
                <T size={15} style={{ flex: 1 }}>
                  {t.from === ME ? `Le pagaste a ${name(t.to)}` : t.to === ME ? `${name(t.from)} te pagó` : `${name(t.from)} le pagó a ${name(t.to)}`}
                </T>
                <T display w={700} size={16}>
                  {money(t.amount, cur)}
                </T>
              </Row>
            ))}
          </List>
        </View>
      )}
    </Screen>
  );
}
