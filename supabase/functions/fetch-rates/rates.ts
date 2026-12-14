// Convierte las respuestas de dolarapi.com en filas para la tabla exchange_rates
// (pesos argentinos por 1 unidad de cada moneda). Sin dependencias de Deno, para probarlo con Node.

export type Quote = { moneda: string; casa: string; compra: number | null; venta: number | null; fechaActualizacion: string };
export type RateRow = { currency: string; kind: 'oficial' | 'blue' | 'ref'; rate: number; fetched_at: string };

export const SOURCES = {
  dolares: 'https://dolarapi.com/v1/dolares',
  brl: 'https://dolarapi.com/v1/cotizaciones/brl',
  clp: 'https://dolarapi.com/v1/cotizaciones/clp',
};

const valid = (q: Quote | undefined): q is Quote & { venta: number } =>
  !!q && typeof q.venta === 'number' && Number.isFinite(q.venta) && q.venta > 0;

/** Usa el precio de venta: es lo que cuesta comprar la moneda para pagar algo. */
export function toRows(dolares: Quote[], brl: Quote | null, clp: Quote | null): RateRow[] {
  const rows: RateRow[] = [];
  for (const casa of ['oficial', 'blue'] as const) {
    const q = dolares.find((d) => d.moneda === 'USD' && d.casa === casa);
    if (valid(q)) rows.push({ currency: 'USD', kind: casa, rate: q.venta, fetched_at: q.fechaActualizacion });
  }
  for (const q of [brl, clp]) {
    if (valid(q ?? undefined)) rows.push({ currency: q!.moneda, kind: 'ref', rate: q!.venta!, fetched_at: q!.fechaActualizacion });
  }
  return rows;
}
