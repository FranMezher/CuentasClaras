import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { Figtree_400Regular } from '@expo-google-fonts/figtree/400Regular';
import { Figtree_500Medium } from '@expo-google-fonts/figtree/500Medium';
import { Figtree_600SemiBold } from '@expo-google-fonts/figtree/600SemiBold';
import { Figtree_700Bold } from '@expo-google-fonts/figtree/700Bold';
import { Figtree_800ExtraBold } from '@expo-google-fonts/figtree/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { Toast } from '@/components/ui';
import { StoreProvider, useStore } from '@/state/store';
import { AppThemeProvider, useAppTheme } from '@/theme/theme';

SplashScreen.preventAutoHideAsync();

function Root() {
  const { c, dark } = useAppTheme();
  const { toast, ready } = useStore();
  // Mientras se recupera la sesión guardada, solo el fondo (sin parpadeo de la bienvenida).
  if (!ready) return <View style={{ flex: 1, backgroundColor: c.bg }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: c.bg } }}>
        <Stack.Screen name="grupos/nuevo" options={{ presentation: 'modal' }} />
        <Stack.Screen name="grupo/[id]/gasto" options={{ presentation: 'modal' }} />
        <Stack.Screen name="grupo/[id]/saldar" options={{ presentation: 'modal' }} />
        <Stack.Screen name="ingresar" options={{ presentation: 'modal' }} />
      </Stack>
      <Toast toast={toast} />
    </View>
  );
}

function Themed() {
  const { profile } = useStore();
  return (
    <AppThemeProvider preference={profile.theme}>
      <Root />
    </AppThemeProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Figtree_400Regular,
    Figtree_500Medium,
    Figtree_600SemiBold,
    Figtree_700Bold,
    Figtree_800ExtraBold,
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    BricolageGrotesque_800ExtraBold,
  });

  useEffect(() => {
    if (loaded || error) SplashScreen.hideAsync();
  }, [loaded, error]);

  if (!loaded && !error) return null;

  return (
    <StoreProvider>
      <Themed />
    </StoreProvider>
  );
}
