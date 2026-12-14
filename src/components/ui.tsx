// Piezas de interfaz compartidas por todas las pantallas.
import type { ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
  type PressableProps,
  type StyleProp,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon, type IconName } from '@/components/Icon';
import { AVATAR_INK, avatarColor, fonts, useAppTheme } from '@/theme/theme';

export const isIOS = Platform.OS === 'ios';
export const isAndroid = Platform.OS === 'android';
/** Radio de los botones grandes: más redondos en Android (Material 3). */
export const BTN_RADIUS = isAndroid ? 28 : 16;
/** En pantallas anchas (web de escritorio) el contenido se centra con este ancho. */
export const MAX_WIDTH = 660;

type Weight = 400 | 500 | 600 | 650 | 700 | 800;
const FIGTREE: Record<Weight, string> = {
  400: fonts.regular,
  500: fonts.medium,
  600: fonts.semibold,
  650: fonts.semibold,
  700: fonts.bold,
  800: fonts.extrabold,
};

/** Texto con la tipografía de la app. `display` usa Bricolage Grotesque (títulos y montos). */
export function T({
  size = 16,
  w = 400,
  display,
  color,
  style,
  ...rest
}: TextProps & { size?: number; w?: Weight; display?: boolean; color?: string }) {
  const { c } = useAppTheme();
  const family = display ? (w >= 800 ? fonts.displayHeavy : w >= 700 ? fonts.display : fonts.displaySemibold) : FIGTREE[w];
  return (
    <Text
      {...rest}
      style={[{ fontFamily: family, fontSize: size, color: color ?? c.ink, letterSpacing: display ? -size * 0.025 : 0 }, style]}
    />
  );
}

export function Avatar({ name, hue, size = 34 }: { name: string; hue: number; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(hue), alignItems: 'center', justifyContent: 'center' }}>
      <T size={Math.round(size * 0.4)} w={700} color={AVATAR_INK}>
        {(name.trim()[0] ?? '?').toUpperCase()}
      </T>
    </View>
  );
}

/** Logo de Cuentas Claras. */
export function Logo({ size = 36 }: { size?: number }) {
  const { c } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <View style={{ width: size, height: size, borderRadius: size * 0.3, backgroundColor: c.brand, alignItems: 'center', justifyContent: 'center' }}>
        <T display w={800} size={size * 0.58} color={c.brandInk} style={{ lineHeight: size * 0.7 }}>
          c
        </T>
      </View>
      <T display w={700} size={size * 0.58}>
        cuentas claras
      </T>
    </View>
  );
}

export function Btn({
  label,
  icon,
  onPress,
  variant = 'primary',
  height = 56,
  style,
  ...rest
}: Omit<PressableProps, 'style'> & {
  label: string;
  icon?: IconName;
  variant?: 'primary' | 'soft' | 'ink' | 'surface' | 'ghost' | 'gray' | 'danger';
  height?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { c } = useAppTheme();
  const v = {
    primary: [c.brand, c.brandInk],
    soft: [c.brandSoft, c.brand],
    ink: [c.ink, c.bg],
    surface: [c.surface, c.ink],
    gray: [c.surface2, c.ink],
    ghost: ['transparent', c.brand],
    danger: [c.surface, c.neg],
  }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      {...rest}
      style={({ pressed }) => [
        { height, borderRadius: height >= 50 ? BTN_RADIUS : 12, backgroundColor: v[0], flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 16, opacity: pressed ? 0.75 : 1 },
        style,
      ]}>
      {icon && <Icon name={icon} size={height >= 56 ? 24 : 20} color={v[1]} />}
      <T size={height >= 56 ? 17 : 15} w={700} color={v[1]}>
        {label}
      </T>
    </Pressable>
  );
}

export function IconBtn({ icon, onPress, label, color, bg, size = 44 }: { icon: IconName; onPress: () => void; label: string; color?: string; bg?: string; size?: number }) {
  const { c } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: bg ?? 'transparent', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      <Icon name={icon} size={22} color={color ?? c.ink} />
    </Pressable>
  );
}

/** Control segmentado (por ejemplo, "Iguales · % · Partes · Montos"). */
export function Segmented<V extends string>({ options, value, onChange, height = 40 }: { options: [V, string][]; value: V; onChange: (v: V) => void; height?: number }) {
  const { c } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 2, padding: 3, borderRadius: 12, backgroundColor: c.surface2 }}>
      {options.map(([v, label]) => {
        const on = v === value;
        return (
          <Pressable
            key={v}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            onPress={() => onChange(v)}
            style={[{ flex: 1, height, borderRadius: 9, alignItems: 'center', justifyContent: 'center' }, on && { backgroundColor: c.surface, ...shadow(1) }]}>
            <T size={14.5} w={on ? 700 : 500} color={on ? c.ink : c.ink2}>
              {label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Switch({ on }: { on: boolean }) {
  const { c } = useAppTheme();
  return (
    <View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: on ? c.pos : c.line, padding: 2 }}>
      <View style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: '#fff', transform: [{ translateX: on ? 20 : 0 }], ...shadow(1) }} />
    </View>
  );
}

/** Aviso con ícono: error, éxito, advertencia o neutro. */
export function Note({ kind, icon, children, style }: { kind: 'neg' | 'pos' | 'warn' | 'plain'; icon: IconName; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useAppTheme();
  const [bg, fg] = { neg: [c.negSoft, c.neg], pos: [c.posSoft, c.pos], warn: [c.warnSoft, c.warn], plain: [c.surface, c.ink2] }[kind];
  return (
    <View style={[{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 12, backgroundColor: bg }, style]}>
      <Icon name={icon} size={20} color={fg} />
      <T size={14} w={kind === 'plain' ? 400 : 650} color={fg} style={{ flex: 1, lineHeight: 19 }}>
        {children}
      </T>
    </View>
  );
}

export function FieldError({ children }: { children: ReactNode }) {
  const { c } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', paddingLeft: 4 }}>
      <Icon name="error" size={18} color={c.neg} />
      <T size={13.5} w={650} color={c.neg} style={{ flexShrink: 1 }}>
        {children}
      </T>
    </View>
  );
}

export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { c } = useAppTheme();
  return (
    <T size={13} w={700} color={c.ink2} style={[{ paddingLeft: 4 }, style]}>
      {children}
    </T>
  );
}

/** Lista agrupada con separadores de 1px (el estilo de tarjeta del diseño). */
export function List({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useAppTheme();
  return <View style={[{ gap: 1, backgroundColor: c.line, borderRadius: 18, overflow: 'hidden' }, style]}>{children}</View>;
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { c } = useAppTheme();
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 14, minHeight: 56, backgroundColor: c.surface }, style]}>{children}</View>;
}

export function shadow(level: 1 | 2): ViewStyle {
  return level === 1
    ? { shadowColor: '#000', shadowOpacity: 0.14, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 }
    : { shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 11, shadowOffset: { width: 0, height: 8 }, elevation: 6 };
}

/**
 * Encabezado de pantalla según la plataforma: en iPhone, "‹ Atrás" en azul y título centrado;
 * en Android y web, flecha y título a la izquierda.
 * `close` es para pantallas que se abren desde abajo (Cancelar / ×).
 */
export function Header({ title, subtitle, back, close, right }: { title?: string; subtitle?: string; back?: string; close?: boolean; right?: ReactNode }) {
  const { c } = useAppTheme();
  const leave = () => (router.canGoBack() ? router.back() : router.replace('/grupos'));
  const leftColor = isIOS ? c.brand : c.ink;
  const left = close ? (
    isIOS ? (
      <Pressable accessibilityRole="button" onPress={leave} hitSlop={8} style={{ height: 44, justifyContent: 'center', paddingHorizontal: 8 }}>
        <T size={17} color={c.brand}>
          Cancelar
        </T>
      </Pressable>
    ) : (
      <IconBtn icon="close" label="Cerrar" onPress={leave} />
    )
  ) : back !== undefined ? (
    <Pressable accessibilityRole="button" accessibilityLabel="Volver" onPress={leave} hitSlop={8} style={{ height: 44, minWidth: 44, flexDirection: 'row', alignItems: 'center', paddingHorizontal: isIOS ? 0 : 10 }}>
      <Icon name={isIOS ? 'chevron_left' : 'arrow_back'} size={isIOS ? 26 : 24} color={leftColor} />
      {isIOS && !!back && (
        <T size={17} color={c.brand} numberOfLines={1} style={{ maxWidth: 120 }}>
          {back}
        </T>
      )}
    </Pressable>
  ) : (
    <View />
  );
  const titleEl = title ? (
    <View style={{ alignItems: isIOS ? 'center' : 'flex-start', flexShrink: 1 }}>
      <T size={isIOS ? 17 : isAndroid ? 22 : 18} w={isIOS ? 650 : isAndroid ? 500 : 700} numberOfLines={1}>
        {title}
      </T>
      {!!subtitle && (
        <T size={12} color={c.ink2} numberOfLines={1}>
          {subtitle}
        </T>
      )}
    </View>
  ) : null;
  return (
    <View style={{ height: isAndroid ? 64 : 52, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, gap: 4 }}>
      {isIOS ? (
        <>
          <View style={{ flex: 1, alignItems: 'flex-start' }}>{left}</View>
          {titleEl}
          <View style={{ flex: 1, alignItems: 'flex-end' }}>{right}</View>
        </>
      ) : (
        <>
          {left}
          <View style={{ flex: 1 }}>{titleEl}</View>
          {right}
        </>
      )}
    </View>
  );
}

/**
 * Contenedor de pantalla: fondo, márgenes seguros, contenido con scroll
 * y, opcionalmente, un botón fijo abajo.
 */
export function Screen({ header, footer, children, scroll = true, contentStyle, topInset = true }: { header?: ReactNode; footer?: ReactNode; children: ReactNode; scroll?: boolean; contentStyle?: StyleProp<ViewStyle>; topInset?: boolean }) {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  const body = scroll ? (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={[{ paddingHorizontal: 16, paddingBottom: footer ? 24 : insets.bottom + 40, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }, contentStyle]}>
      {children}
    </ScrollView>
  ) : (
    <View style={[{ flex: 1, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }, contentStyle]}>{children}</View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: topInset ? insets.top : 0 }}>
      {header && <View style={{ width: '100%', maxWidth: MAX_WIDTH + 32, alignSelf: 'center' }}>{header}</View>}
      {body}
      {footer && (
        <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(insets.bottom, 16) + 4, backgroundColor: c.bg }}>
          <View style={{ width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>{footer}</View>
        </View>
      )}
    </View>
  );
}

export function Toast({ toast }: { toast: { message: string; kind: 'ok' | 'error' } | null }) {
  const { c } = useAppTheme();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  const error = toast.kind === 'error';
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 100, alignItems: 'center' }}>
      <View
        accessibilityLiveRegion="polite"
        accessibilityRole="alert"
        style={{ flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: error ? c.neg : c.ink, paddingVertical: 12, paddingHorizontal: 18, borderRadius: 14, maxWidth: 520, ...shadow(2) }}>
        <Icon name={error ? 'error' : 'check_circle'} size={20} color={error ? '#fff' : c.bg} />
        <T size={15} w={650} color={error ? '#fff' : c.bg} style={{ flexShrink: 1 }}>
          {toast.message}
        </T>
      </View>
    </View>
  );
}
