// Cotizaciones: pesos argentinos por 1 unidad de cada moneda.
// Con Supabase conectado se usan las de la tabla exchange_rates (las actualiza la función
// fetch-rates desde dolarapi.com) y se guardan en el dispositivo para usarlas sin conexión.
// Sin datos, se usan los valores de referencia de acá abajo.
import type { Currency } from './format';
import { getPref, setPref } from './prefs';

export type RateKind = 'blue' | 'oficial' | 'ref' | 'manual';
export type RateOption = { id: RateKind; label: string; value: number | null };
export type StoredRate = { currency: string; kind: string; rate: number; fetched_at: string };

const LABELS: Record<string, string> = { 'USD/blue': 'Dólar blue', 'USD/oficial': 'Dólar oficial', 'CLP/ref': 'Peso chileno', 'BRL/ref': 'Real' };

/** Valores de referencia (diciembre de 2026), solo si nunca se pudo consultar la base. */
const REFERENCE: StoredRate[] = [
  { currency: 'USD', kind: 'blue', rate: 1680, fetched_at: '' },
  { currency: 'USD', kind: 'oficial', rate: 1655, fetched_at: '' },
  { currency: 'CLP', kind: 'ref', rate: 1.58, fetched_at: '' },
  { currency: 'BRL', kind: 'ref', rate: 282.56, fetched_at: '' },
];

let stored: StoredRate[] = getPref<StoredRate[]>('rates', []);

/** Lo llama el store al leer exchange_rates. */
export function setStoredRates(rows: StoredRate[]) {
  if (!rows.length) return;
  stored = rows.map((r) => ({ ...r, rate: Number(r.rate) }));
  setPref('rates', stored);
}

const table = () => (stored.length ? stored : REFERENCE);

export function rateOptions(cur: Currency): RateOption[] {
  const kinds = cur === 'USD' ? ['blue', 'oficial'] : ['ref'];
  return kinds
    .map((k) => table().find((r) => r.currency === cur && r.kind === k))
    .filter((r): r is StoredRate => !!r)
    .map((r) => ({ id: r.kind as RateKind, label: LABELS[`${r.currency}/${r.kind}`] ?? r.currency, value: r.rate }));
}

/** "Hoy 10:42", "ayer 18:30", "12/12 09:00"; o null si son valores de referencia. */
export function ratesUpdatedLabel(): string | null {
  const t = table().reduce((min, r) => (r.fetched_at && (!min || r.fetched_at < min) ? r.fetched_at : min), '');
  if (!t) return null;
  const d = new Date(t);
  const now = new Date();
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const day = (x: Date) => x.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (day(d) === day(now)) return `hoy ${hm}`;
  if (day(d) === day(yesterday)) return `ayer ${hm}`;
  return `${d.getDate()}/${d.getMonth() + 1} ${hm}`;
}

/** Dólar blue en pesos, para mostrar totales en otra moneda en Inicio. */
export const usdToArs = () => rateOptions('USD')[0]?.value ?? 1680;

export type ResolvedRate = { rate: number | null; label: string | null; source: RateKind | null };

/**
 * Cuántas unidades de la moneda base vale 1 unidad de `cur`.
 * Si la base no es el peso, se calcula una cotización cruzada a través del peso.
 */
export function resolveRate(cur: Currency, base: Currency, kind: RateKind, manualRate: number): ResolvedRate {
  if (cur === base) return { rate: 1, label: null, source: null };
  if (kind === 'manual') return { rate: manualRate > 0 ? manualRate : null, label: 'Valor a mano', source: 'manual' };
  const pick = (c: Currency) => {
    if (c === 'ARS') return { value: 1, label: '', id: null as RateKind | null };
    const opts = rateOptions(c);
    return opts.find((o) => o.id === kind) ?? opts[0];
  };
  const a = pick(cur);
  const b = pick(base);
  if (!a?.value || !b?.value) return { rate: null, label: null, source: null };
  const source = (cur === 'USD' || base === 'USD' ? (a.id ?? b.id) : 'ref') as RateKind | null;
  return { rate: a.value / b.value, label: base === 'ARS' ? a.label : 'Cotización cruzada', source };
}
