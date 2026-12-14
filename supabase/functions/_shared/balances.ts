// GENERADO desde src/lib/balances.ts con `npm run sync:shared`. No editar acá.
// Balances y simplificación de deudas.
// Todos los montos van en centavos (enteros) para evitar errores de redondeo.

export type Transfer = { from: string; to: string; amount: number };

/**
 * Recibe el balance neto de cada miembro (positivo: le deben; negativo: debe)
 * y devuelve la menor cantidad práctica de pagos para dejar a todos en cero.
 * Usa el método greedy: el que más debe le paga al que más tiene que cobrar.
 */
export function simplifyDebts(balances: Record<string, number>): Transfer[] {
  const debtors: { id: string; amount: number }[] = [];
  const creditors: { id: string; amount: number }[] = [];

  for (const [id, amount] of Object.entries(balances)) {
    if (amount < 0) debtors.push({ id, amount: -amount });
    else if (amount > 0) creditors.push({ id, amount });
  }

  debtors.sort((a, b) => b.amount - a.amount);
  creditors.sort((a, b) => b.amount - a.amount);

  const transfers: Transfer[] = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    const amount = Math.min(debtor.amount, creditor.amount);
    if (amount > 0) transfers.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) d++;
    if (creditor.amount === 0) c++;
  }
  return transfers;
}

/** Divide un monto en partes iguales; los centavos que sobran van a los primeros. */
export function splitEqually(amount: number, memberIds: string[]): Record<string, number> {
  const base = Math.floor(amount / memberIds.length);
  let remainder = amount - base * memberIds.length;
  const result: Record<string, number> = {};
  for (const id of memberIds) {
    result[id] = base + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;
  }
  return result;
}

/** Divide un monto según partes (por ejemplo, una pareja cuenta como 2). */
export function splitByShares(amount: number, shares: Record<string, number>): Record<string, number> {
  const ids = Object.keys(shares);
  const total = ids.reduce((sum, id) => sum + shares[id], 0);
  const result: Record<string, number> = {};
  let assigned = 0;
  for (const id of ids) {
    result[id] = Math.floor((amount * shares[id]) / total);
    assigned += result[id];
  }
  // Reparte los centavos que quedaron por redondeo.
  for (let i = 0; assigned < amount; i = (i + 1) % ids.length) {
    result[ids[i]]++;
    assigned++;
  }
  return result;
}

/** Divide un monto por porcentajes que deben sumar 100. */
export function splitByPercentage(amount: number, percentages: Record<string, number>): Record<string, number> {
  const total = Object.values(percentages).reduce((a, b) => a + b, 0);
  if (Math.abs(total - 100) > 0.001) throw new Error('Los porcentajes tienen que sumar 100');
  return splitByShares(amount, percentages);
}
