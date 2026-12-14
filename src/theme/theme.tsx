// Colores y tipografías del diseño (Claude Design: "Vaquita App"), adaptados a Cuentas Claras.
// Los colores del diseño estaban en oklch; acá van convertidos a hex para React Native.
import { createContext, useContext, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  ink: string;
  ink2: string;
  line: string;
  brand: string;
  brandInk: string;
  brandSoft: string;
  pos: string;
  posSoft: string;
  neg: string;
  negSoft: string;
  warn: string;
  warnSoft: string;
  scrim: string;
};

const light: Palette = {
  bg: '#F7F6F3',
  surface: '#FFFFFF',
  surface2: '#EFEDE8',
  ink: '#1B1A17',
  ink2: '#5F5C55',
  line: '#E4E1DA',
  brand: '#1F68BC',
  brandInk: '#FFFFFF',
  brandSoft: '#DCEDFF',
  pos: '#21763C',
  posSoft: '#DCF7E1',
  neg: '#BD3931',
  negSoft: '#FFE7E3',
  warn: '#875814',
  warnSoft: '#FEEDC9',
  scrim: 'rgba(10,10,9,0.4)',
};

const dark: Palette = {
  bg: '#131312',
  surface: '#1D1C1A',
  surface2: '#292825',
  ink: '#F3F1EC',
  ink2: '#ABA79E',
  line: '#34322E',
  brand: '#7CB4FC',
  brandInk: '#0F1420',
  brandSoft: '#1A314E',
  pos: '#72D48A',
  posSoft: '#1A3520',
  neg: '#FC9285',
  negSoft: '#4A231F',
  warn: '#EDBF71',
  warnSoft: '#403012',
  scrim: 'rgba(0,0,0,0.5)',
};

/** Fondo y tinta de los avatares, por tono (los avatares siempre llevan texto oscuro). */
const AVATAR: Record<number, string> = {
  255: '#A5CAFB', 350: '#F0B2CF', 150: '#A2D7AC', 200: '#86D7DC', 40: '#F5B6A0',
  85: '#DFC48B', 30: '#F7B4A9', 80: '#E3C28C', 300: '#CFBCF4', 220: '#8AD4EB',
};
export const AVATAR_HUES = [255, 350, 150, 200, 40, 85, 300, 220, 30, 80];
export const avatarColor = (hue: number) => AVATAR[hue] ?? AVATAR[255];
export const AVATAR_INK = '#1B1A17';

/** Ícono de categoría: [fondo, tinta] en claro y oscuro. */
const TILE_LIGHT: Record<number, [string, string]> = {
  255: ['#DAEDFF', '#255691'], 350: ['#FFE1EF', '#81385E'], 150: ['#D9F3DD', '#196632'],
  30: ['#FFE2DC', '#88392E'], 80: ['#FAE9CE', '#754C00'], 300: ['#EFE6FF', '#5F4589'], 220: ['#CFF2FE', '#00627F'],
};
const TILE_DARK: Record<number, [string, string]> = {
  255: ['#23364F', '#A9D4FF'], 350: ['#492A39', '#FFB9D9'], 150: ['#223D27', '#A7E2B2'],
  30: ['#4C2B26', '#FFBBAE'], 80: ['#433215', '#F0CB8D'], 300: ['#392F4B', '#DAC4FF'], 220: ['#113B47', '#8BDFFA'],
};

export const fonts = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_600SemiBold',
  bold: 'Figtree_700Bold',
  extrabold: 'Figtree_800ExtraBold',
  display: 'BricolageGrotesque_700Bold',
  displaySemibold: 'BricolageGrotesque_600SemiBold',
  displayHeavy: 'BricolageGrotesque_800ExtraBold',
};

export type ThemePreference = 'system' | 'light' | 'dark';

type ThemeValue = { c: Palette; dark: boolean; tile: (hue: number) => [string, string] };
const ThemeContext = createContext<ThemeValue>({ c: light, dark: false, tile: (h) => TILE_LIGHT[h] ?? TILE_LIGHT[220] });

export function AppThemeProvider({ preference, children }: { preference: ThemePreference; children: ReactNode }) {
  const system = useColorScheme();
  const isDark = preference === 'system' ? system === 'dark' : preference === 'dark';
  const value: ThemeValue = {
    c: isDark ? dark : light,
    dark: isDark,
    tile: (h) => (isDark ? TILE_DARK : TILE_LIGHT)[h] ?? (isDark ? TILE_DARK : TILE_LIGHT)[220],
  };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useAppTheme = () => useContext(ThemeContext);
