// Formato de montos y fechas en español rioplatense.
// Los montos se guardan en centavos (enteros); acá se pasan a texto y viceversa.

export type Currency = 'ARS' | 'USD' | 'CLP' | 'BRL';

export const CURRENCY_SYMBOL: Record<Currency, string> = { ARS: '$', USD: 'US$', CLP: 'CLP$', BRL: 'R$' };
export const CURRENCY_NAME: Record<Currency, string> = {
  ARS: 'Pesos',
  USD: 'Dólares',
  CLP: 'P. chilenos',
  BRL: 'Reales',
};

const groupThousands = (s: string) => s.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

/** 1234567 centavos → "12.345,67" (sin decimales si son cero). */
export function centsToStr(cents: number): string {
  const abs = Math.abs(Math.round(cents));
  const int = Math.floor(abs / 100);
  const dec = abs % 100;
  return groupThousands(String(int)) + (dec ? ',' + String(dec).padStart(2, '0') : '');
}

/** 1234567 centavos en ARS → "$ 12.345,67". Usa espacio duro para que no se corte. */
export function money(cents: number, cur: Currency = 'ARS'): string {
  return CURRENCY_SYMBOL[cur] + ' ' + centsToStr(cents);
}

/** Lee un número escrito a la argentina ("84.000", "12,5") como decimal. */
export function parseNumber(s: string | undefined | null): number {
  if (!s) return 0;
  return parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;
}

/** Lee un monto escrito a la argentina y lo devuelve en centavos. */
export function parseCents(s: string | undefined | null): number {
  return Math.round(parseNumber(s) * 100);
}

/** Limpia lo que se va tipeando en un campo de monto: miles con punto, hasta 2 decimales con coma. */
export function cleanAmountInput(raw: string): string {
  const s = String(raw).replace(/[^\d,]/g, '');
  const i = s.indexOf(',');
  let a = i < 0 ? s : s.slice(0, i);
  const b = i < 0 ? null : s.slice(i + 1).replace(/,/g, '').slice(0, 2);
  a = a.replace(/^0+(?=\d)/, '');
  if (a === '' && b !== null) a = '0';
  a = groupThousands(a);
  return b !== null ? a + ',' + b : a;
}

/** Un número decimal (por ejemplo un porcentaje) en formato local: 33.33 → "33,33". */
export function numberToStr(n: number): string {
  return centsToStr(Math.round(n * 100));
}

export function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? '';
  return names.slice(0, -1).join(', ') + ' y ' + names[names.length - 1];
}

// ---- Fechas (YYYY-MM-DD, hora local) ----

const DAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const MONTHS = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(iso: string, n: number): string {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}

export const today = () => toISODate(new Date());

/** Encabezado de un día en la lista de gastos: "Hoy · lunes 14 de diciembre", "Domingo 13 de diciembre". */
export function dayHeading(iso: string, todayIso = today()): string {
  const d = fromISODate(iso);
  const long = `${DAYS[d.getDay()]} ${d.getDate()} de ${MONTHS[d.getMonth()]}`;
  if (iso === todayIso) return `Hoy · ${long}`;
  if (iso === addDays(todayIso, -1)) return `Ayer · ${long}`;
  return cap(long);
}

/** Fecha corta: "Hoy", "Ayer", "Sáb 12 dic". */
export function shortDay(iso: string, todayIso = today()): string {
  if (iso === todayIso) return 'Hoy';
  if (iso === addDays(todayIso, -1)) return 'Ayer';
  const d = fromISODate(iso);
  return `${cap(DAYS[d.getDay()].slice(0, 3))} ${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
}

/** Rango de un viaje: "12 al 18 dic". */
export function dateRange(from: string, to: string): string {
  const a = fromISODate(from);
  const b = fromISODate(to);
  const m = (d: Date) => MONTHS[d.getMonth()].slice(0, 3);
  return a.getMonth() === b.getMonth()
    ? `${a.getDate()} al ${b.getDate()} ${m(b)}`
    : `${a.getDate()} ${m(a)} al ${b.getDate()} ${m(b)}`;
}
