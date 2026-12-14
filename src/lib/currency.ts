// Cotizaciones. Por ahora son valores de referencia fijos: la consulta a una API
// (dólar oficial y blue) es la etapa 6 del plan y va a reemplazar REFERENCE_RATES.
import type { Currency } from './format';

export type RateKind = 'blue' | 'oficial' | 'ref' | 'manual';
export type RateOption = { id: RateKind; label: string; value: number | null };

/** Pesos argentinos por 1 unidad de cada moneda. */
const REFERENCE_RATES: Partial<Record<Currency, RateOption[]>> = {
  USD: [
    { id: 'blue', label: 'Dólar blue', value: 1230 },
    { id: 'oficial', label: 'Dólar oficial', value: 1045 },
  ],
  CLP: [{ id: 'ref', label: 'Peso chileno', value: 1.32 }],
  BRL: [{ id: 'ref', label: 'Real', value: 215 }],
};

export function rateOptions(cur: Currency): RateOption[] {
  return REFERENCE_RATES[cur] ?? [];
}

/** Dólar blue en pesos, para mostrar totales en otra moneda en Inicio. */
export const usdToArs = () => REFERENCE_RATES.USD![0].value!;

export type ResolvedRate = { rate: number | null; label: string | null };

/**
 * Cuántas unidades de la moneda base vale 1 unidad de `cur`.
 * Si la base no es el peso, se calcula una cotización cruzada a través del peso.
 */
export function resolveRate(cur: Currency, base: Currency, kind: RateKind, manualRate: number): ResolvedRate {
  if (cur === base) return { rate: 1, label: null };
  if (kind === 'manual') return { rate: manualRate > 0 ? manualRate : null, label: 'Valor a mano' };
  const pick = (c: Currency) => {
    if (c === 'ARS') return { value: 1, label: '' };
    const opts = rateOptions(c);
    return opts.find((o) => o.id === kind) ?? opts[0];
  };
  const a = pick(cur);
  const b = pick(base);
  if (!a?.value || !b?.value) return { rate: null, label: null };
  return { rate: a.value / b.value, label: base === 'ARS' ? a.label : 'Cotización cruzada' };
}
