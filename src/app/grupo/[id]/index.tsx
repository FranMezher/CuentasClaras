// 05 · Detalle del grupo: tu balance y los gastos y pagos, agrupados por día.
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon, type IconName } from '@/components/Icon';
import { Avatar, Btn, Header, IconBtn, Screen, T } from '@/components/ui';
import { categoryById } from '@/lib/categories';
import { dayHeading, joinNames, money } from '@/lib/format';
import { balanceLabel, balancesOf, groupSubtitle, transfersOf } from '@/state/derived';
import { ME, fullName, shortName, useGroup, useStore, type Group } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

type Item = { key: string; expenseId?: string; date: string; order: number; icon: IconName; hue: number; title: string; sub: string; rLabel: string; rAmt: string };

function itemsOf(g: Group): Item[] {
  const name = (id: string) => shortName(g.members.find((m) => m.id === id));
  const items: Item[] = [];
  g.expenses.forEach((e, i) => {
    const cat = categoryById(e.category);
    const ps = Object.keys(e.payers);
    const who = ps.length > 1 ? `Pagaron ${joinNames(ps.map(name))}` : ps[0] === ME ? 'Pagaste vos' : `Pagó ${name(ps[0])}`;
    const mode = { equal: '', shares: ' · por partes', pct: ' · por %', exact: ' · montos exactos' }[e.splitMode];
    const mine = e.split[ME] ?? 0;
    const api = e.source === 'api' ? ' · cargado por API' : '';
    items.push({ key: e.id, expenseId: e.id, date: e.spentOn, order: i, icon: cat.icon, hue: cat.hue, title: e.description, sub: `${who} · ${money(e.amount, e.currency)}${mode}${api}`, rLabel: mine ? 'Te toca' : 'No participás', rAmt: mine ? money(mine, g.baseCurrency) : '' });
  });
  g.settlements.forEach((t, i) => {
    const title = t.from === ME ? `Le pagaste a ${name(t.to)}` : t.to === ME ? `${name(t.from)} te pagó` : `${name(t.from)} le pagó a ${name(t.to)}`;
    items.push({ key: t.id, date: t.paidOn, order: 1000 + i, icon: 'payments', hue: 150, title, sub: t.method === 'cash' ? 'Pago en efectivo' : 'Pago por transferencia', rLabel: 'Pago', rAmt: money(t.amount, g.baseCurrency) });
  });
  return items.sort((a, b) => (a.date === b.date ? b.order - a.order : a.date < b.date ? 1 : -1));
}

export default function GroupDetail() {
  const { c, tile } = useAppTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const group = useGroup(id);
  const { profile } = useStore();
  if (!group) return <Redirect href="/grupos" />;

  const net = balancesOf(group)[ME] ?? 0;
  const tr = transfersOf(group);
  const b = balanceLabel(net, group.baseCurrency, c);
  const name = (mid: string) => shortName(group.members.find((m) => m.id === mid));
  const detail =
    net < 0
      ? 'A ' + joinNames(tr.filter((t) => t.from === ME).map((t) => name(t.to)))
      : net > 0
        ? 'De ' + joinNames(tr.filter((t) => t.to === ME).map((t) => name(t.from)))
        : group.expenses.length
          ? 'No le debés nada a nadie.'
          : 'Todavía no hay gastos.';

  const items = itemsOf(group);
  const days = [...new Set(items.map((i) => i.date))];
  const params = { id: group.id };

  return (
    <Screen
      header={<Header back="Grupos" right={<IconBtn icon="person_add" label="Invitar" color={c.ink} onPress={() => router.push({ pathname: '/grupo/[id]/invitar', params })} />} />}
      footer={<Btn label="Gasto" icon="add" height={58} onPress={() => router.push({ pathname: '/grupo/[id]/gasto', params })} />}
      contentStyle={{ paddingHorizontal: 0 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 4, paddingBottom: 16, paddingHorizontal: 20 }}>
        <View style={{ width: 60, height: 60, borderRadius: 18, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
          <T size={34} style={{ lineHeight: 42 }}>
            {group.emoji}
          </T>
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T display w={700} size={30} style={{ lineHeight: 33 }}>
            {group.name}
          </T>
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <View style={{ flexDirection: 'row', paddingRight: 7 }}>
              {group.members.map((m) => (
                <View key={m.id} style={{ marginRight: -7, borderWidth: 2, borderColor: c.bg, borderRadius: 14 }}>
                  <Avatar name={fullName(m, profile)} hue={m.hue} size={24} />
                </View>
              ))}
            </View>
            <T size={13} color={c.ink2} style={{ marginLeft: 8 }}>
              {groupSubtitle(group)}
            </T>
          </View>
        </View>
      </View>

      <View style={{ marginHorizontal: 16, padding: 16, borderRadius: 22, backgroundColor: c.surface, gap: 14 }}>
        <View>
          <T size={14} w={700} color={b.color}>
            {b.label}
          </T>
          <T display w={700} size={40} color={b.color} style={{ lineHeight: 44 }}>
            {b.amt || money(0, group.baseCurrency)}
          </T>
          <T size={14} color={c.ink2} style={{ marginTop: 2 }}>
            {detail}
          </T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Btn label="Balances" icon="swap_horiz" variant="soft" height={44} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/grupo/[id]/balances', params })} />
          <Btn label="Resumen" icon="bar_chart" variant="gray" height={44} style={{ flex: 1 }} onPress={() => router.push({ pathname: '/grupo/[id]/resumen', params })} />
        </View>
      </View>

      {items.length ? (
        <View style={{ gap: 18, paddingTop: 22, paddingHorizontal: 16 }}>
          {days.map((d) => (
            <View key={d} style={{ gap: 8 }}>
              <T size={13} w={700} color={c.ink2} style={{ paddingLeft: 4 }}>
                {dayHeading(d)}
              </T>
              <View style={{ gap: 1, backgroundColor: c.line, borderRadius: 18, overflow: 'hidden' }}>
                {items
                  .filter((i) => i.date === d)
                  .map((r) => {
                    const [bg, fg] = tile(r.hue);
                    return (
                      <Pressable
                        key={r.key}
                        disabled={!r.expenseId}
                        accessibilityRole={r.expenseId ? 'button' : undefined}
                        accessibilityHint={r.expenseId ? 'Editar gasto' : undefined}
                        onPress={() => r.expenseId && router.push({ pathname: '/grupo/[id]/gasto', params: { id: group.id, gasto: r.expenseId } })}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14, backgroundColor: pressed ? c.surface2 : c.surface, minHeight: 66 })}>
                        <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                          <Icon name={r.icon} size={22} color={fg} />
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <T size={16} w={650} numberOfLines={1}>
                            {r.title}
                          </T>
                          <T size={13} color={c.ink2} style={{ marginTop: 2, lineHeight: 17 }}>
                            {r.sub}
                          </T>
                        </View>
                        <View style={{ alignItems: 'flex-end' }}>
                          <T size={12} color={c.ink2}>
                            {r.rLabel}
                          </T>
                          {!!r.rAmt && (
                            <T display w={700} size={17}>
                              {r.rAmt}
                            </T>
                          )}
                        </View>
                      </Pressable>
                    );
                  })}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={{ marginTop: 22, marginHorizontal: 16, paddingVertical: 32, paddingHorizontal: 24, borderRadius: 22, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.line, alignItems: 'center', gap: 10 }}>
          <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.brandSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="receipt_long" size={32} color={c.brand} />
          </View>
          <T display w={700} size={22}>
            Todavía no hay gastos
          </T>
          <T size={15} color={c.ink2} style={{ textAlign: 'center', lineHeight: 22, maxWidth: 270 }}>
            Cargá el primero: la nafta, la cabaña o el súper. Te lleva menos de 15 segundos.
          </T>
        </View>
      )}
    </Screen>
  );
}
