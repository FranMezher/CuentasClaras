import type { IconName } from '@/components/Icon';

export type CategoryId = 'transporte' | 'alojamiento' | 'super' | 'bebidas' | 'comida' | 'salidas' | 'otros';
export type Category = { id: CategoryId; label: string; icon: IconName; hue: number };

export const CATEGORIES: Category[] = [
  { id: 'transporte', label: 'Transporte', icon: 'local_gas_station', hue: 255 },
  { id: 'alojamiento', label: 'Alojamiento', icon: 'cottage', hue: 30 },
  { id: 'super', label: 'Súper', icon: 'shopping_cart', hue: 150 },
  { id: 'bebidas', label: 'Bebidas', icon: 'sports_bar', hue: 80 },
  { id: 'comida', label: 'Comida', icon: 'restaurant', hue: 350 },
  { id: 'salidas', label: 'Salidas', icon: 'local_activity', hue: 300 },
  { id: 'otros', label: 'Otros', icon: 'receipt_long', hue: 220 },
];

const KEYWORDS: [RegExp, CategoryId][] = [
  [/naft|combust|peaje|remis|uber|taxi|colectivo|micro|vuelo/i, 'transporte'],
  [/caba|hotel|airbnb|hostel|depto|alquiler/i, 'alojamiento'],
  [/s[uú]per|chino|almac|verdu|carni/i, 'super'],
  [/cerve|birra|vino|fernet|bebida|trago/i, 'bebidas'],
  [/asado|cena|almuerzo|desayuno|resto|pizza|helado|choco/i, 'comida'],
  [/excursi|entrada|ski|aerosilla|boliche|cerro/i, 'salidas'],
];

export const categoryById = (id: CategoryId) => CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[6];

/** Adivina la categoría por la descripción ("Nafta" → Transporte). */
export function guessCategory(description: string): CategoryId {
  return KEYWORDS.find(([re]) => re.test(description))?.[1] ?? 'otros';
}
