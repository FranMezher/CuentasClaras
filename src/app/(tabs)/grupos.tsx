// 02 · Inicio: total de lo que debés o te deben, y tus grupos.
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/Icon';
import { Avatar, Screen, T, isAndroid, shadow } from '@/components/ui';
import { usdToArs } from '@/lib/currency';
import { money } from '@/lib/format';
import { balanceLabel, groupSubtitle, myNet, toArs } from '@/state/derived';
import { useStore } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

export default function Home() {
  const { c } = useAppTheme();
  const { groups, profile } = useStore();

  let pos = 0;
  let neg = 0;
  for (const g of groups) {
    const ars = toArs(myNet(g), g.baseCurrency);
    if (ars > 0) pos += ars;
    else neg -= ars;
  }
  const pref = profile.preferredCurrency;
  const rate = usdToArs();
  const conv = (ars: number) => (pref === 'USD' ? Math.round(ars / rate) : ars);
  const tot = pos - neg;
  const totalColor = tot < 0 ? c.neg : tot > 0 ? c.pos : c.ink2;

  const openAdd = () => {
    if (!groups.length) {
      router.push('/grupos/nuevo');
      return;
    }
    router.push({ pathname: '/grupo/[id]/gasto', params: { id: groups[0].id } });
  };

  return (
    <View style={{ flex: 1 }}>
      <Screen contentStyle={{ paddingHorizontal: 0, paddingBottom: 120 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, paddingBottom: 12, paddingHorizontal: 20 }}>
          <T display w={700} size={34}>
            Grupos
          </T>
          <Pressable accessibilityRole="button" accessibilityLabel="Perfil" onPress={() => router.navigate('/perfil')}>
            <Avatar name={profile.name || 'Vos'} hue={255} size={44} />
          </Pressable>
        </View>

        <View style={{ marginHorizontal: 16, padding: 18, borderRadius: 22, backgroundColor: c.surface, gap: 12 }}>
          <View>
            <T size={15} w={650} color={totalColor}>
              {tot < 0 ? 'En total debés' : tot > 0 ? 'En total te deben' : 'Estás al día'}
            </T>
            <T display w={700} size={44} color={totalColor} style={{ lineHeight: 48 }}>
              {money(Math.abs(conv(tot)), pref)}
            </T>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: c.posSoft }}>
              <Icon name="south_west" size={16} color={c.pos} />
              <T size={13} w={700} color={c.pos}>
                Te deben {money(conv(pos), pref)}
              </T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, borderRadius: 10, backgroundColor: c.negSoft }}>
              <Icon name="north_east" size={16} color={c.neg} />
              <T size={13} w={700} color={c.neg}>
                Debés {money(conv(neg), pref)}
              </T>
            </View>
          </View>
          <T size={12} color={c.ink2}>
            En {pref === 'USD' ? 'dólares' : 'pesos'}, con dólar blue a {money(rate * 100)}.
          </T>
        </View>

        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingTop: 22, paddingBottom: 6, paddingLeft: 20, paddingRight: 16 }}>
          <T display w={700} size={20}>
            Tus grupos
          </T>
          <Pressable accessibilityRole="button" onPress={() => router.push('/grupos/nuevo')} style={{ height: 44, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4 }}>
            <Icon name="add" size={22} color={c.brand} />
            <T size={16} w={650} color={c.brand}>
              Nuevo grupo
            </T>
          </Pressable>
        </View>

        <View style={{ gap: 8, paddingHorizontal: 16 }}>
          {!groups.length && (
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push('/grupos/nuevo')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, borderWidth: 1.5, borderStyle: 'dashed', borderColor: c.brand, backgroundColor: c.brandSoft }}>
              <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="luggage" size={26} color={c.brandInk} />
              </View>
              <View style={{ gap: 2, flex: 1 }}>
                <T size={17} w={700}>
                  ¿Se viene un viaje o una juntada?
                </T>
                <T size={14} color={c.ink2}>
                  Creá el grupo y sumá a tus amigos.
                </T>
              </View>
            </Pressable>
          )}
          {groups.map((g) => {
            const b = balanceLabel(myNet(g), g.baseCurrency, c);
            return (
              <Pressable
                key={g.id}
                accessibilityRole="button"
                onPress={() => router.push({ pathname: '/grupo/[id]', params: { id: g.id } })}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: c.surface, opacity: pressed ? 0.8 : 1 })}>
                <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                  <T size={26}>{g.emoji}</T>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <T size={17} w={650} numberOfLines={1}>
                    {g.name}
                  </T>
                  <T size={13} color={c.ink2}>
                    {groupSubtitle(g)}
                  </T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T size={12} w={700} color={b.color}>
                    {b.label}
                  </T>
                  {!!b.amt && (
                    <T display w={700} size={18} color={b.color}>
                      {b.amt}
                    </T>
                  )}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Screen>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Cargar gasto"
        onPress={openAdd}
        style={({ pressed }) => ({ position: 'absolute', right: 16, bottom: 16, height: 56, paddingLeft: 16, paddingRight: 22, borderRadius: isAndroid ? 16 : 28, backgroundColor: c.brand, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.85 : 1, ...shadow(2) })}>
        <Icon name="add" size={26} color={c.brandInk} />
        <T size={17} w={700} color={c.brandInk}>
          Gasto
        </T>
      </Pressable>
    </View>
  );
}
