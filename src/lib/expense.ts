// Cálculo de un gasto a partir del formulario, y balances de un grupo.
// Todo en centavos. Lo que se escribe en el formulario está en la moneda del gasto;
// lo que se guarda (quién pagó y cuánto le toca a cada uno) va en la moneda base del grupo.
import { simplifyDebts, splitByPercentage, splitByShares, splitEqually, type Transfer } from './balances.ts';
import { centsToStr, money, numberToStr, parseCents, parseNumber, type Currency } from './format.ts';

export type SplitMode = 'equal' | 'pct' | 'shares' | 'exact';
export type PayMode = 'single' | 'multi';

export type ExpenseInput = {
  memberIds: string[];
  amountStr: string;
  currency: Currency;
  /** Unidades de moneda base por 1 unidad de la moneda del gasto; null si falta la cotización. */
  rate: number | null;
  payMode: PayMode;
  payer: string;
  payAmts: Record<string, string>;
  splitMode: SplitMode;
  included: Record<string, boolean>;
  pct: Record<string, string>;
  shares: Record<string, number>;
  exact: Record<string, string>;
};

export type ExpenseCalc = {
  /** Monto en la moneda del gasto. */
  amount: number;
  /** Monto convertido a la moneda base (0 si falta la cotización). */
  baseAmount: number;
  /** Parte de cada uno, en la moneda del gasto (para mostrar mientras se edita). */
  preview: Record<string, number>;
  splitError: string | null;
  splitInfo: string;
  payError: string | null;
  payInfo: string;
  amountError: boolean;
  rateError: boolean;
  ok: boolean;
  /** Listo para guardar, en moneda base. */
  payers: Record<string, number>;
  split: Record<string, number>;
};

const positive = (o: Record<string, number>) => {
  const r: Record<string, number> = {};
  for (const k of Object.keys(o)) if (o[k] > 0) r[k] = o[k];
  return r;
};

/** Reparte `amount` en proporción a `weights`, ignorando los que tienen peso cero. */
function proportional(amount: number, weights: Record<string, number>): Record<string, number> {
  const w = positive(weights);
  if (!Object.keys(w).length || amount <= 0) return {};
  return splitByShares(amount, w);
}

/** Un gasto ya guardado, como lo tiene el store (pagos y división en moneda base). */
export type SavedExpense = {
  amount: number;
  currency: Currency;
  rate: number;
  payers: Record<string, number>;
  split: Record<string, number>;
  splitMode: SplitMode;
};

export type ExpenseForm = Pick<ExpenseInput, 'amountStr' | 'payMode' | 'payer' | 'payAmts' | 'splitMode' | 'included' | 'pct' | 'shares' | 'exact'>;

/**
 * Reparte `total` (centavos) en proporción a `weights`, redondeando, y le suma la diferencia
 * al más grande para que la suma dé exacto `total`.
 */
function scaleTo(total: number, weights: Record<string, number>): Record<string, number> {
  const ids = Object.keys(weights).filter((k) => weights[k] > 0);
  const sum = ids.reduce((a, k) => a + weights[k], 0);
  const out: Record<string, number> = {};
  if (!ids.length || !sum) return out;
  for (const k of ids) out[k] = Math.round((weights[k] / sum) * total);
  const diff = total - ids.reduce((a, k) => a + out[k], 0);
  const big = ids.reduce((a, k) => (weights[k] > weights[a] ? k : a), ids[0]);
  out[big] += diff;
  return out;
}

/**
 * Arma el formulario para editar un gasto guardado. Lo guardado está en moneda base,
 * así que los montos se vuelven a la moneda del gasto; los porcentajes y las partes
 * se reconstruyen a partir de cuánto le tocó a cada uno.
 */
export function expenseToForm(e: SavedExpense, memberIds: string[]): ExpenseForm {
  const payerIds = Object.keys(e.payers).filter((k) => e.payers[k] > 0);
  const multi = payerIds.length > 1;
  const payAmts: Record<string, string> = {};
  if (multi) for (const [k, v] of Object.entries(scaleTo(e.amount, e.payers))) payAmts[k] = centsToStr(v);

  const inSplit = (m: string) => (e.split[m] ?? 0) > 0;
  const included: Record<string, boolean> = {};
  const pct: Record<string, string> = {};
  const shares: Record<string, number> = {};
  const exact: Record<string, string> = {};
  for (const m of memberIds) included[m] = inSplit(m);

  if (e.splitMode === 'pct') {
    // En centésimos de punto (10000 = 100 %), para que sumen exacto 100.
    const hundredths = scaleTo(10000, e.split);
    for (const m of memberIds) pct[m] = numberToStr((hundredths[m] ?? 0) / 100);
  } else if (e.splitMode === 'shares') {
    const parts = Object.values(e.split).filter((v) => v > 0);
    const unit = parts.length ? Math.min(...parts) : 1;
    for (const m of memberIds) shares[m] = inSplit(m) ? Math.round((e.split[m] / unit) * 100) / 100 : 0;
  } else if (e.splitMode === 'exact') {
    const cents = scaleTo(e.amount, e.split);
    for (const m of memberIds) exact[m] = centsToStr(cents[m] ?? 0);
  }

  return {
    amountStr: centsToStr(e.amount),
    payMode: multi ? 'multi' : 'single',
    payer: payerIds[0] ?? 'yo',
    payAmts,
    splitMode: e.splitMode,
    included,
    pct,
    shares,
    exact,
  };
}

export function calcExpense(f: ExpenseInput): ExpenseCalc {
  const mem = f.memberIds;
  const cur = f.currency;
  const amount = parseCents(f.amountStr);
  const baseAmount = f.rate ? Math.round(amount * f.rate) : 0;

  let splitError: string | null = null;
  let splitInfo = '';
  let preview: Record<string, number> = {};
  let split: Record<string, number> = {};

  if (f.splitMode === 'equal') {
    const inc = mem.filter((m) => f.included[m] !== false);
    if (!inc.length) splitError = 'Elegí al menos una persona.';
    else {
      preview = amount > 0 ? splitEqually(amount, inc) : {};
      split = baseAmount > 0 ? splitEqually(baseAmount, inc) : {};
      splitInfo = `Entre ${inc.length} de ${mem.length}` + (amount ? ` · ${money(Math.floor(amount / inc.length), cur)} cada uno` : '');
    }
  } else if (f.splitMode === 'pct') {
    const pct: Record<string, number> = {};
    let sum = 0;
    for (const m of mem) {
      pct[m] = parseNumber(f.pct[m]);
      sum += pct[m];
    }
    sum = Math.round(sum * 100) / 100;
    if (Math.abs(sum - 100) > 0.001) {
      splitError =
        sum < 100
          ? `Los porcentajes suman ${numberToStr(sum)} %. Faltan ${numberToStr(100 - sum)} %.`
          : `Los porcentajes suman ${numberToStr(sum)} %. Sobran ${numberToStr(sum - 100)} %.`;
    } else {
      const p = positive(pct);
      preview = amount > 0 ? splitByPercentage(amount, p) : {};
      split = baseAmount > 0 ? splitByPercentage(baseAmount, p) : {};
      splitInfo = 'Suman 100 %';
    }
  } else if (f.splitMode === 'shares') {
    const sh: Record<string, number> = {};
    let tot = 0;
    for (const m of mem) {
      sh[m] = f.shares[m] ?? 1;
      tot += sh[m];
    }
    if (!tot) splitError = 'Asigná al menos una parte.';
    else {
      preview = proportional(amount, sh);
      split = proportional(baseAmount, sh);
      splitInfo = `${tot} partes` + (amount ? ` · ${money(Math.floor(amount / tot), cur)} cada parte` : '');
    }
  } else {
    const ex: Record<string, number> = {};
    let sum = 0;
    for (const m of mem) {
      ex[m] = parseCents(f.exact[m]);
      sum += ex[m];
    }
    const diff = amount - sum;
    preview = ex;
    if (diff !== 0) {
      splitError =
        diff > 0
          ? `La división suma ${money(sum, cur)}. Faltan ${money(diff, cur)} para llegar al total.`
          : `La división suma ${money(sum, cur)}. Te pasaste por ${money(-diff, cur)}.`;
    } else {
      // En moneda base se reparte en proporción, así la suma da exacto el total convertido.
      split = proportional(baseAmount, ex);
      splitInfo = `Suma ${money(sum, cur)}, igual al total`;
    }
  }

  let payError: string | null = null;
  let payInfo = '';
  let payers: Record<string, number> = {};
  if (f.payMode === 'single') {
    payers = baseAmount > 0 ? { [f.payer]: baseAmount } : {};
  } else {
    const paid: Record<string, number> = {};
    let sum = 0;
    for (const m of mem) {
      paid[m] = parseCents(f.payAmts[m]);
      sum += paid[m];
    }
    const diff = amount - sum;
    if (diff !== 0 || !sum) {
      payError =
        diff >= 0
          ? `Los pagos suman ${money(sum, cur)}. Faltan ${money(diff, cur)}.`
          : `Los pagos suman ${money(sum, cur)}. Sobran ${money(-diff, cur)}.`;
    } else {
      payers = proportional(baseAmount, paid);
      payInfo = `Suma ${money(sum, cur)}, igual al total`;
    }
  }

  const amountError = amount <= 0;
  const rateError = f.rate === null;
  return {
    amount,
    baseAmount,
    preview,
    splitError,
    splitInfo,
    payError,
    payInfo,
    amountError,
    rateError,
    ok: !amountError && !rateError && !splitError && !payError,
    payers: positive(payers),
    split: positive(split),
  };
}

export type Ledger = {
  memberIds: string[];
  expenses: { payers: Record<string, number>; split: Record<string, number> }[];
  settlements: { from: string; to: string; amount: number }[];
};

/** Balance neto de cada miembro: positivo, le deben; negativo, debe. */
export function netBalances(g: Ledger): Record<string, number> {
  const n: Record<string, number> = {};
  for (const m of g.memberIds) n[m] = 0;
  for (const e of g.expenses) {
    for (const p in e.payers) n[p] = (n[p] ?? 0) + e.payers[p];
    for (const s in e.split) n[s] = (n[s] ?? 0) - e.split[s];
  }
  for (const t of g.settlements) {
    n[t.from] = (n[t.from] ?? 0) + t.amount;
    n[t.to] = (n[t.to] ?? 0) - t.amount;
  }
  return n;
}

export function groupTransfers(g: Ledger): Transfer[] {
  return simplifyDebts(netBalances(g));
}
