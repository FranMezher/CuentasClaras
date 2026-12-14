import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calcExpense, groupTransfers, netBalances, type ExpenseInput } from './expense.ts';

const base: ExpenseInput = {
  memberIds: ['yo', 'sofi', 'juan', 'lu'],
  amountStr: '',
  currency: 'ARS',
  rate: 1,
  payMode: 'single',
  payer: 'yo',
  payAmts: {},
  splitMode: 'equal',
  included: {},
  pct: {},
  shares: {},
  exact: {},
};

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);

test('nafta en partes iguales entre 4', () => {
  const c = calcExpense({ ...base, amountStr: '84.000' });
  assert.equal(c.ok, true);
  assert.deepEqual(c.payers, { yo: 8_400_000 });
  assert.deepEqual(c.split, { yo: 2_100_000, sofi: 2_100_000, juan: 2_100_000, lu: 2_100_000 });
});

test('gasto en dólares se convierte a pesos con la cotización', () => {
  const c = calcExpense({ ...base, amountStr: '480', currency: 'USD', rate: 1230, payer: 'sofi' });
  assert.equal(c.baseAmount, 59_040_000);
  assert.deepEqual(c.payers, { sofi: 59_040_000 });
  assert.equal(c.split.yo, 14_760_000);
});

test('sin cotización no se puede guardar', () => {
  const c = calcExpense({ ...base, amountStr: '480', currency: 'USD', rate: null });
  assert.equal(c.rateError, true);
  assert.equal(c.ok, false);
});

test('por partes: 1, 1, 2, 2', () => {
  const c = calcExpense({ ...base, amountStr: '96.000', splitMode: 'shares', shares: { yo: 1, sofi: 1, juan: 2, lu: 2 } });
  assert.deepEqual(c.split, { yo: 1_600_000, sofi: 1_600_000, juan: 3_200_000, lu: 3_200_000 });
});

test('montos exactos que no suman el total dan error', () => {
  const c = calcExpense({
    ...base,
    amountStr: '96.000',
    splitMode: 'exact',
    exact: { yo: '20.000', sofi: '20.000', juan: '30.000', lu: '20.000' },
  });
  assert.equal(c.ok, false);
  assert.match(c.splitError!, /Faltan \$ 6\.000/);
});

test('porcentajes que no suman 100 dan error', () => {
  const c = calcExpense({ ...base, amountStr: '1.000', splitMode: 'pct', pct: { yo: '50', sofi: '30' } });
  assert.match(c.splitError!, /Faltan 20 %/);
});

test('excluir a alguien de la división', () => {
  const c = calcExpense({ ...base, amountStr: '100', included: { lu: false } });
  assert.equal(c.split.lu, undefined);
  assert.equal(sum(c.split), 10_000);
});

test('varios pagadores tienen que sumar el total', () => {
  const bad = calcExpense({ ...base, amountStr: '1.000', payMode: 'multi', payAmts: { yo: '600' } });
  assert.equal(bad.ok, false);
  const ok = calcExpense({ ...base, amountStr: '1.000', payMode: 'multi', payAmts: { yo: '600', sofi: '400' } });
  assert.deepEqual(ok.payers, { yo: 60_000, sofi: 40_000 });
});

test('en moneda extranjera lo guardado suma exacto el total convertido', () => {
  const c = calcExpense({ ...base, amountStr: '10', currency: 'CLP', rate: 1.32, splitMode: 'shares', shares: { yo: 1, sofi: 1, juan: 1, lu: 0 } });
  assert.equal(sum(c.split), c.baseAmount);
  assert.equal(sum(c.payers), c.baseAmount);
});

test('balances y pagos sugeridos del grupo', () => {
  const ledger = {
    memberIds: ['yo', 'sofi'],
    expenses: [{ payers: { yo: 1000 }, split: { yo: 500, sofi: 500 } }],
    settlements: [],
  };
  assert.deepEqual(netBalances(ledger), { yo: 500, sofi: -500 });
  assert.deepEqual(groupTransfers(ledger), [{ from: 'sofi', to: 'yo', amount: 500 }]);
  const settled = { ...ledger, settlements: [{ from: 'sofi', to: 'yo', amount: 500 }] };
  assert.deepEqual(groupTransfers(settled), []);
});
