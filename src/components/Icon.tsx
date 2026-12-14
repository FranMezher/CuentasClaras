// Íconos: SF Symbols en iPhone y Material Symbols en Android y web (expo-symbols).
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import type { ColorValue } from 'react-native';

/** Nombre Material Symbols → nombre SF Symbols equivalente. */
const SF = {
  add: 'plus',
  remove: 'minus',
  arrow_forward: 'arrow.right',
  arrow_back: 'arrow.left',
  chevron_left: 'chevron.left',
  chevron_right: 'chevron.right',
  expand_more: 'chevron.down',
  check: 'checkmark',
  check_circle: 'checkmark.circle.fill',
  radio_button_checked: 'largecircle.fill.circle',
  radio_button_unchecked: 'circle',
  close: 'xmark',
  delete: 'trash',
  error: 'exclamationmark.circle.fill',
  info: 'info.circle',
  cloud_off: 'icloud.slash',
  south_west: 'arrow.down.left',
  north_east: 'arrow.up.right',
  luggage: 'suitcase.rolling.fill',
  person_add: 'person.badge.plus',
  swap_horiz: 'arrow.left.arrow.right',
  bar_chart: 'chart.bar.fill',
  receipt_long: 'doc.text',
  payments: 'banknote',
  ios_share: 'square.and.arrow.up',
  share: 'square.and.arrow.up',
  content_copy: 'doc.on.doc',
  logout: 'rectangle.portrait.and.arrow.right',
  account_balance_wallet: 'wallet.pass',
  call_split: 'arrow.triangle.branch',
  sell: 'tag',
  calendar_today: 'calendar',
  hourglass_top: 'hourglass',
  currency_exchange: 'dollarsign.arrow.circlepath',
  group: 'person.2.fill',
  person: 'person.fill',
  local_gas_station: 'fuelpump.fill',
  cottage: 'house.fill',
  shopping_cart: 'cart.fill',
  sports_bar: 'mug.fill',
  restaurant: 'fork.knife',
  local_activity: 'ticket.fill',
} as const;

export type IconName = keyof typeof SF;
type SymbolName = Extract<SymbolViewProps['name'], { ios?: unknown }>;

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color: ColorValue }) {
  const symbol = { ios: SF[name], android: name, web: name } as SymbolName;
  return <SymbolView name={symbol} size={size} tintColor={color} />;
}
