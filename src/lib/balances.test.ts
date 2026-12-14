import { test } from 'node:test';
import assert from 'node:assert/strict';
import { simplifyDebts, splitByPercentage, splitByShares, splitEqually } from './balances.ts';

test('simplifica una cadena A debe a B y B debe a C', () => {
  // A debe 1000, B queda en cero, C cobra 1000.
  assert.deepEqual(simplifyDebts({ A: -1000, B: 0, C: 1000 }), [{ from: 'A', to: 'C', amount: 1000 }]);
});

test('todos quedan en cero después de los pagos', () => {
  const balances = { Juan: -4500, Sofi: 9000, Lucas: -1500, Meli: -3000 };
  const transfers = simplifyDebts(balances);
  const after: Record<string, number> = { ...balances };
  for (const t of transfers) {
    after[t.from] += t.amount;
    after[t.to] -= t.amount;
  }
  assert.ok(Object.values(after).every((v) => v === 0));
  assert.ok(transfers.length <= 3);
});

test('partes iguales reparte los centavos sobrantes', () => {
  assert.deepEqual(splitEqually(1000, ['a', 'b', 'c']), { a: 334, b: 333, c: 333 });
});

test('por partes respeta el total', () => {
  const r = splitByShares(10001, { pareja: 2, solo: 1 });
  assert.equal(r.pareja + r.solo, 10001);
  assert.equal(r.pareja, 6668);
});

test('porcentajes que no suman 100 dan error', () => {
  assert.throws(() => splitByPercentage(1000, { a: 50, b: 40 }));
});
