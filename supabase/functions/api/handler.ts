// API pública de Cuentas Claras (v1): las rutas, la validación y el cálculo de las divisiones.
// No depende de Deno, así que se prueba con Node (supabase/tests/api.test.mjs).
// La autenticación y las escrituras las hacen las funciones api_* de la base
// (migración 0004), que reciben el token del usuario.
import { simplifyDebts, splitByPercentage, splitByShares, splitEqually } from '../_shared/balances.ts';

export type RpcError = { message: string; hint?: string | null; code?: string };
export type Rpc = (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: RpcError | null }>;

const CURRENCIES = ['ARS', 'USD', 'CLP', 'BRL'];
const CATEGORIES = ['transporte', 'alojamiento', 'super', 'bebidas', 'comida', 'salidas', 'otros'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Código de error de la base (campo hint) → estado HTTP. El resto es 400. */
const STATUS: Record<string, number> = {
  invalid_token: 401,
  not_authenticated: 401,
  insufficient_scope: 403,
  not_found: 404,
  conflict: 409,
  rate_limited: 429,
};

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type, idempotency-key',
  'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
};

class ApiError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const json = (status: number, body: unknown, extra: Record<string, string> = {}) =>
  new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS, ...extra },
  });

const invalid = (message: string) => new ApiError(400, 'invalid_request', message);

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCents = (v: unknown, allowZero = false): v is number =>
  typeof v === 'number' && Number.isSafeInteger(v) && (allowZero ? v >= 0 : v > 0);

async function call<T>(rpc: Rpc, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await rpc(fn, args);
  if (error) {
    const code = error.hint && /^[a-z_]+$/.test(error.hint) ? error.hint : 'error';
    throw new ApiError(STATUS[code] ?? (code === 'error' ? 500 : 400), code, error.message);
  }
  return data as T;
}

/** Valida que `o` sea { member_id: número } con ids del grupo. */
function memberMap(o: unknown, field: string, memberIds: string[], check: (v: unknown) => boolean, rule: string): Record<string, number> {
  if (!isObject(o) || !Object.keys(o).length) throw invalid(`${field} tiene que ser un objeto { member_id: ${rule} }.`);
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(o)) {
    if (!memberIds.includes(k)) throw new ApiError(400, 'invalid_member', `${field}: ${k} no es miembro del grupo.`);
    if (!check(v)) throw invalid(`${field}.${k} tiene que ser ${rule}.`);
    out[k] = v as number;
  }
  return out;
}

const sum = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
const positive = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v > 0));

type Context = { base_currency: string; my_member_id: string; member_ids: string[]; rate: number | string | null; rate_source: string | null };

async function createExpense(rpc: Rpc, token: string, groupId: string, body: unknown, idempotencyKey: string | null) {
  if (!isObject(body)) throw invalid('El cuerpo tiene que ser un objeto JSON.');
  const { description, amount, currency, exchange_rate, rate_kind, spent_on, category, paid_by, split } = body;
  const externalId = body.external_id ?? idempotencyKey;

  if (typeof description !== 'string' || !description.trim() || description.length > 200)
    throw invalid('description es obligatorio (texto de hasta 200 caracteres).');
  if (!isCents(amount)) throw invalid('amount es obligatorio: un entero en centavos, mayor que cero (ej. $ 84.000 = 8400000).');
  if (currency !== undefined && !CURRENCIES.includes(currency as string)) throw invalid(`currency tiene que ser ${CURRENCIES.join(', ')}.`);
  if (exchange_rate !== undefined && exchange_rate !== null && !(typeof exchange_rate === 'number' && exchange_rate > 0))
    throw invalid('exchange_rate tiene que ser un número mayor que cero (unidades de la moneda base por 1 unidad de currency).');
  if (rate_kind !== undefined && rate_kind !== 'blue' && rate_kind !== 'oficial') throw invalid('rate_kind tiene que ser blue u oficial.');
  if (spent_on !== undefined && !(typeof spent_on === 'string' && DATE.test(spent_on))) throw invalid('spent_on tiene que ser una fecha YYYY-MM-DD.');
  if (category !== undefined && !CATEGORIES.includes(category as string)) throw invalid(`category tiene que ser ${CATEGORIES.join(', ')}.`);
  if (externalId !== undefined && externalId !== null && !(typeof externalId === 'string' && externalId.length >= 1 && externalId.length <= 200))
    throw invalid('external_id (o el encabezado Idempotency-Key) tiene que ser un texto de hasta 200 caracteres.');

  const ctx = await call<Context>(rpc, 'api_expense_context', {
    p_token: token,
    p_group: groupId,
    p_currency: (currency as string | undefined) ?? 'ARS',
    p_kind: (rate_kind as string | undefined) ?? 'blue',
  });
  const cur = (currency as string | undefined) ?? ctx.base_currency;
  const foreign = cur !== ctx.base_currency;
  let rate = 1;
  let rateSource: string | null = null;
  if (foreign) {
    if (typeof exchange_rate === 'number') {
      rate = exchange_rate;
      rateSource = 'manual';
    } else if (ctx.rate !== null) {
      rate = Number(ctx.rate);
      rateSource = ctx.rate_source;
    } else {
      throw new ApiError(400, 'missing_rate', `No hay cotización guardada para ${cur}. Mandá exchange_rate.`);
    }
  }
  const total = foreign ? Math.round((amount as number) * rate) : (amount as number);
  const ids = ctx.member_ids;

  // Quién pagó: en la moneda del gasto. Por defecto, el dueño del token.
  const paid = paid_by === undefined ? { [ctx.my_member_id]: amount as number } : memberMap(paid_by, 'paid_by', ids, (v) => isCents(v), 'un entero en centavos mayor que cero');
  if (sum(paid) !== amount) throw new ApiError(400, 'payers_mismatch', `paid_by suma ${sum(paid)} y amount es ${amount}.`);
  const payersBase = foreign ? splitByShares(total, paid) : paid;

  // Cómo se divide, ya convertido a la moneda base.
  if (!isObject(split)) throw invalid('split es obligatorio, por ejemplo { "type": "equal" }.');
  let shares: Record<string, number>;
  switch (split.type) {
    case 'equal': {
      const members = split.members === undefined ? ids : split.members;
      if (!Array.isArray(members) || !members.length) throw invalid('split.members tiene que ser una lista de member_id.');
      for (const m of members) if (!ids.includes(m as string)) throw new ApiError(400, 'invalid_member', `split.members: ${m} no es miembro del grupo.`);
      shares = splitEqually(total, [...new Set(members as string[])]);
      break;
    }
    case 'percentage': {
      const pct = memberMap(split.percentages, 'split.percentages', ids, (v) => typeof v === 'number' && v >= 0, 'un porcentaje (0 a 100)');
      if (Math.abs(sum(pct) - 100) > 0.001) throw new ApiError(400, 'split_mismatch', `Los porcentajes suman ${sum(pct)} y tienen que sumar 100.`);
      shares = splitByPercentage(total, positive(pct));
      break;
    }
    case 'shares': {
      const parts = memberMap(split.shares, 'split.shares', ids, (v) => typeof v === 'number' && v >= 0, 'un número de partes (0 o más)');
      if (sum(parts) <= 0) throw new ApiError(400, 'split_mismatch', 'Asigná al menos una parte.');
      shares = splitByShares(total, positive(parts));
      break;
    }
    case 'exact': {
      const amounts = memberMap(split.amounts, 'split.amounts', ids, (v) => isCents(v, true), 'un entero en centavos');
      if (sum(amounts) !== amount) throw new ApiError(400, 'split_mismatch', `split.amounts suma ${sum(amounts)} y amount es ${amount}.`);
      shares = foreign ? splitByShares(total, positive(amounts)) : amounts;
      break;
    }
    default:
      throw invalid('split.type tiene que ser equal, percentage, shares o exact.');
  }

  const created = await call<Record<string, unknown>>(rpc, 'api_create_expense', {
    p_token: token,
    p_group: groupId,
    p_description: description.trim(),
    p_amount: amount,
    p_currency: cur,
    p_split_type: split.type,
    p_payers: payersBase,
    p_shares: shares,
    p_exchange_rate: foreign ? rate : null,
    p_rate_source: rateSource,
    p_category: category ?? null,
    p_spent_on: spent_on ?? null,
    p_external_id: externalId ?? null,
  });
  const { created: isNew, ...expense } = created;
  return json(isNew ? 201 : 200, { ...expense, base_currency: ctx.base_currency, base_amount: total });
}

async function recordSettlement(rpc: Rpc, token: string, groupId: string, body: unknown) {
  if (!isObject(body)) throw invalid('El cuerpo tiene que ser un objeto JSON.');
  const { from, to, amount, method, paid_on } = body;
  if (typeof from !== 'string' || !UUID.test(from) || typeof to !== 'string' || !UUID.test(to)) throw invalid('from y to son obligatorios (member_id).');
  if (!isCents(amount)) throw invalid('amount es obligatorio: un entero en centavos, mayor que cero.');
  if (method !== undefined && method !== 'transfer' && method !== 'cash') throw invalid('method tiene que ser transfer o cash.');
  if (paid_on !== undefined && !(typeof paid_on === 'string' && DATE.test(paid_on))) throw invalid('paid_on tiene que ser una fecha YYYY-MM-DD.');
  const s = await call(rpc, 'api_record_settlement', {
    p_token: token,
    p_group: groupId,
    p_from: from,
    p_to: to,
    p_amount: amount,
    p_method: method ?? 'transfer',
    p_paid_on: paid_on ?? null,
  });
  return json(201, s);
}

type Balances = { base_currency: string; members: { member_id: string; display_name: string; is_guest: boolean; net: number | string }[] };

export async function handle(req: Request, rpc: Rpc): Promise<Response> {
  if (req.method === 'OPTIONS') return json(204, null);
  try {
    const url = new URL(req.url);
    // La función se publica en /functions/v1/api; las rutas empiezan en /v1.
    const match = url.pathname.match(/^.*\/v1(\/.*)?$/);
    const path = (match?.[1] ?? '/').replace(/\/+$/, '') || '/';
    const parts = path.split('/').filter(Boolean);

    if (!match || path === '/') {
      return json(200, { name: 'Cuentas Claras API', version: 'v1', docs: 'https://github.com/FranMezher/CuentasClaras/blob/main/docs/api.md' });
    }

    const auth = req.headers.get('authorization') ?? '';
    const token = auth.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw new ApiError(401, 'invalid_token', 'Falta el token: mandalo en el encabezado Authorization: Bearer <token>.');

    const body = async () => {
      try {
        return await req.json();
      } catch {
        throw invalid('El cuerpo no es JSON válido.');
      }
    };
    const route = `${req.method} /${parts.map((p, i) => (i % 2 === 1 ? ':id' : p)).join('/')}`;
    const groupId = parts[1];
    if (groupId && !UUID.test(groupId)) throw new ApiError(404, 'not_found', 'No encontramos el grupo, o no sos miembro.');

    switch (route) {
      case 'GET /me':
        return json(200, await call(rpc, 'api_me', { p_token: token }));
      case 'GET /groups':
        return json(200, { data: await call(rpc, 'api_groups', { p_token: token }) });
      case 'GET /groups/:id':
        return json(200, await call(rpc, 'api_group', { p_token: token, p_group: groupId }));
      case 'GET /groups/:id/members': {
        const g = await call<{ members: unknown[] }>(rpc, 'api_group', { p_token: token, p_group: groupId });
        return json(200, { data: g.members });
      }
      case 'GET /groups/:id/expenses': {
        const before = url.searchParams.get('before');
        const limit = Number(url.searchParams.get('limit') ?? 50);
        if (before && Number.isNaN(Date.parse(before))) throw invalid('before tiene que ser una fecha ISO (created_at del último gasto recibido).');
        if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw invalid('limit tiene que ser un entero entre 1 y 100.');
        const data = await call<{ created_at: string }[]>(rpc, 'api_expenses', { p_token: token, p_group: groupId, p_before: before, p_limit: limit });
        return json(200, { data, next_before: data.length === limit ? data[data.length - 1].created_at : null });
      }
      case 'POST /groups/:id/expenses':
        return await createExpense(rpc, token, groupId, await body(), req.headers.get('idempotency-key'));
      case 'DELETE /groups/:id/expenses/:id': {
        if (!UUID.test(parts[3])) throw new ApiError(404, 'not_found', 'No encontramos el gasto.');
        await call(rpc, 'api_delete_expense', { p_token: token, p_expense: parts[3] });
        return json(204, null);
      }
      case 'GET /groups/:id/balances': {
        const b = await call<Balances>(rpc, 'api_balances', { p_token: token, p_group: groupId });
        const members = b.members.map((m) => ({ ...m, net: Number(m.net) }));
        const transfers = simplifyDebts(Object.fromEntries(members.map((m) => [m.member_id, m.net])));
        return json(200, { base_currency: b.base_currency, members, transfers });
      }
      case 'POST /groups/:id/settlements':
        return await recordSettlement(rpc, token, groupId, await body());
      default:
        throw new ApiError(404, 'not_found', `No existe la ruta ${req.method} /v1${path}.`);
    }
  } catch (e) {
    if (e instanceof ApiError) return json(e.status, { error: e.code, message: e.message });
    console.error(e);
    return json(500, { error: 'internal', message: 'Error inesperado. Probá de nuevo en un rato.' });
  }
}
