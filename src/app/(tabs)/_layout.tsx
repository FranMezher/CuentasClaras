// Pestañas Grupos y Perfil. En Android la pestaña activa lleva la "píldora" de Material 3.
import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { T, isAndroid } from '@/components/ui';
import { useStore } from '@/state/store';
import { useAppTheme } from '@/theme/theme';

const TABS: Record<string, [string, IconName]> = { grupos: ['Grupos', 'group'], perfil: ['Perfil', 'person'] };

export default function TabsLayout() {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  const { signedIn } = useStore();
  if (!signedIn) return <Redirect href="/" />;

  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: c.bg } }}
      tabBar={({ state, navigateToTab }) => (
        <View
          style={{
            flexDirection: 'row',
            justifyContent: 'space-around',
            paddingTop: isAndroid ? 12 : 6,
            paddingBottom: Math.max(insets.bottom, 10),
            backgroundColor: isAndroid ? c.surface2 : c.surface,
            borderTopWidth: isAndroid ? 0 : 1,
            borderTopColor: c.line,
          }}>
          {state.routes.map((route, i) => {
            const on = state.index === i;
            const [label, icon] = TABS[route.name] ?? [route.name, 'group'];
            const color = on ? (isAndroid ? c.ink : c.brand) : c.ink2;
            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                onPress={() => !on && navigateToTab(route.key)}
                style={{ width: 120, alignItems: 'center', gap: 4, minHeight: 48 }}>
                <View style={{ width: 64, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: on && isAndroid ? c.brandSoft : 'transparent' }}>
                  <Icon name={icon} size={24} color={color} />
                </View>
                <T size={12} w={on ? 700 : 500} color={color}>
                  {label}
                </T>
              </Pressable>
            );
          })}
        </View>
      )}>
      <Tabs.Screen name="grupos" />
      <Tabs.Screen name="perfil" />
    </Tabs>
  );
}
