// Cálculos derivados del estado que usan varias pantallas.
import { resolveRate } from '@/lib/currency';
import { groupTransfers, netBalances, type Ledger } from '@/lib/expense';
import { dateRange, money, type Currency } from '@/lib/format';
import { ME, type Group } from '@/state/store';
import type { Palette } from '@/theme/theme';

export const ledger = (g: Group): Ledger => ({ memberIds: g.members.map((m) => m.id), expenses: g.expenses, settlements: g.settlements });
export const balancesOf = (g: Group) => netBalances(ledger(g));
export const transfersOf = (g: Group) => groupTransfers(ledger(g));
export const myNet = (g: Group) => balancesOf(g)[ME] ?? 0;

export function groupSubtitle(g: Group): string {
  const n = g.members.length;
  return `${n} ${n === 1 ? 'persona' : 'personas'}` + (g.startsOn && g.endsOn ? ` · ${dateRange(g.startsOn, g.endsOn)}` : '');
}

/** Pasa centavos de una moneda a pesos con la cotización de referencia. */
export function toArs(cents: number, cur: Currency): number {
  return Math.round(cents * (resolveRate(cur, 'ARS', 'blue', 0).rate ?? 0));
}

/** Etiqueta, monto y color para un balance. `other`: habla de otra persona ("Le deben" en vez de "Te deben"). */
export function balanceLabel(cents: number, cur: Currency, c: Palette, other = false) {
  if (cents > 0) return { label: other ? 'Le deben' : 'Te deben', amt: money(cents, cur), color: c.pos };
  if (cents < 0) return { label: other ? 'Debe' : 'Debés', amt: money(-cents, cur), color: c.neg };
  return { label: other ? 'Al día' : 'Estás al día', amt: '', color: c.ink2 };
}
