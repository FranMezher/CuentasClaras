// Estado de la app. Dos implementaciones con la misma forma:
//  - Supabase (si están las variables de entorno): sesión real, datos en la base y tiempo real.
//  - Local (si no): todo en memoria, para probar la app sin backend.
// Las pantallas solo usan useStore(), así que no les importa cuál está activa.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { CategoryId } from '@/lib/categories';
import { setStoredRates, type StoredRate } from '@/lib/currency';
import type { SplitMode } from '@/lib/expense';
import type { Currency } from '@/lib/format';
import { getPref, setPref } from '@/lib/prefs';
import { authCallback, isSupabaseConfigured, supabase, type AuthCallback } from '@/lib/supabase';
import { AVATAR_HUES, type ThemePreference } from '@/theme/theme';

/** Id del usuario dentro de cada grupo. En Supabase se traduce a su id de miembro real. */
export const ME = 'yo';

export type Member = { id: string; name: string; hue: number; guest: boolean; alias?: string; role?: 'admin' | 'member' };

export type Expense = {
  id: string;
  description: string;
  category: CategoryId;
  /** Monto en la moneda en que se pagó, en centavos. */
  amount: number;
  currency: Currency;
  /** Cotización usada (moneda base por unidad); 1 si es la moneda base. */
  rate: number;
  rateLabel: string | null;
  rateSource?: string | null;
  /** En moneda base, en centavos. */
  payers: Record<string, number>;
  split: Record<string, number>;
  splitMode: SplitMode;
  spentOn: string;
  source?: 'app' | 'api';
};

export type Settlement = { id: string; from: string; to: string; amount: number; method: 'transfer' | 'cash'; paidOn: string };

export type Group = {
  id: string;
  name: string;
  emoji: string;
  baseCurrency: Currency;
  startsOn: string | null;
  endsOn: string | null;
  inviteCode: string;
  members: Member[];
  expenses: Expense[];
  settlements: Settlement[];
  /** Solo en Supabase: el id real del usuario como miembro de este grupo. */
  myMemberId?: string;
};

export type Profile = { name: string; alias: string; preferredCurrency: 'ARS' | 'USD'; theme: ThemePreference; /** Elegido al registrarse; no se edita. */ username?: string | null };
export type NewGroup = Pick<Group, 'name' | 'emoji' | 'baseCurrency' | 'startsOn' | 'endsOn'>;
export type ToastKind = 'ok' | 'error';

export type Store = {
  mode: 'local' | 'supabase';
  /** false mientras se recupera la sesión guardada. */
  ready: boolean;
  signedIn: boolean;
  email: string | null;
  profile: Profile;
  groups: Group[];
  loading: boolean;
  refresh: () => Promise<void>;
  /** Solo en modo local: entrar sin cuenta. */
  signInLocal: () => void;
  signOut: () => Promise<void>;
  updateProfile: (p: Partial<Profile>) => void;
  createGroup: (g: NewGroup) => Promise<string>;
  addGuest: (groupId: string, name: string) => Promise<void>;
  addExpense: (groupId: string, e: Omit<Expense, 'id'>) => Promise<void>;
  updateExpense: (groupId: string, expenseId: string, e: Omit<Expense, 'id'>) => Promise<void>;
  deleteExpense: (groupId: string, expenseId: string) => Promise<void>;
  addSettlement: (groupId: string, s: Omit<Settlement, 'id'>) => Promise<void>;
  toast: { message: string; kind: ToastKind } | null;
  flash: (msg: string, kind?: ToastKind) => void;
};

const StoreContext = createContext<Store | null>(null);

const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const inviteCode = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
const defaultProfile = (): Profile => ({ name: '', alias: '', preferredCurrency: 'ARS', theme: getPref<ThemePreference>('theme', 'system') });

function useToast() {
  const [toast, setToast] = useState<Store['toast']>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flash = useCallback((message: string, kind: ToastKind = 'ok') => {
    clearTimeout(timer.current);
    setToast({ message, kind });
    timer.current = setTimeout(() => setToast(null), kind === 'error' ? 3500 : 2200);
  }, []);
  return { toast, flash };
}

// ------------------------------------------------------------------ modo local

function LocalStoreProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile>(defaultProfile);
  const [groups, setGroups] = useState<Group[]>([]);
  const { toast, flash } = useToast();

  const updateGroup = useCallback((id: string, fn: (g: Group) => Group) => {
    setGroups((gs) => gs.map((g) => (g.id === id ? fn(g) : g)));
  }, []);

  const value = useMemo<Store>(
    () => ({
      mode: 'local',
      ready: true,
      signedIn,
      email: null,
      profile,
      groups,
      loading: false,
      toast,
      flash,
      refresh: async () => {},
      signInLocal: () => setSignedIn(true),
      signOut: async () => setSignedIn(false),
      updateProfile: (p) => {
        if (p.theme) setPref('theme', p.theme);
        setProfile((x) => ({ ...x, ...p }));
      },
      createGroup: async (g) => {
        const id = newId('g');
        setGroups((gs) => [
          { ...g, id, inviteCode: inviteCode(), members: [{ id: ME, name: '', hue: 255, guest: false, role: 'admin' }], expenses: [], settlements: [] },
          ...gs,
        ]);
        return id;
      },
      addGuest: async (groupId, name) =>
        updateGroup(groupId, (g) => ({
          ...g,
          members: [...g.members, { id: newId('m'), name, hue: AVATAR_HUES[g.members.length % AVATAR_HUES.length], guest: true }],
        })),
      addExpense: async (groupId, e) => updateGroup(groupId, (g) => ({ ...g, expenses: [...g.expenses, { ...e, id: newId('e') }] })),
      updateExpense: async (groupId, expenseId, e) =>
        updateGroup(groupId, (g) => ({ ...g, expenses: g.expenses.map((x) => (x.id === expenseId ? { ...x, ...e, id: expenseId } : x)) })),
      deleteExpense: async (groupId, expenseId) => updateGroup(groupId, (g) => ({ ...g, expenses: g.expenses.filter((x) => x.id !== expenseId) })),
      addSettlement: async (groupId, t) => updateGroup(groupId, (g) => ({ ...g, settlements: [...g.settlements, { ...t, id: newId('p') }] })),
    }),
    [signedIn, profile, groups, toast, flash, updateGroup],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

// ------------------------------------------------------------------ modo Supabase

const GROUP_SELECT = `
  id, name, emoji, base_currency, starts_on, ends_on, invite_code, created_at,
  group_members (id, user_id, display_name, hue, role, joined_at),
  expenses (id, description, category, amount, currency, exchange_rate, rate_source, split_type, spent_on, source, created_at, deleted_at,
    expense_payers (member_id, amount), expense_shares (member_id, amount)),
  settlements (id, from_member, to_member, amount, method, paid_on, created_at)`;

const RATE_LABELS: Record<string, string> = { blue: 'Dólar blue', oficial: 'Dólar oficial', ref: 'Cotización', manual: 'Valor a mano', guardado: 'Último guardado' };

// Filas de PostgREST sin tipos generados todavía (ver docs/pendientes-backend.md, parte 1).
function mapGroup(row: any, uid: string, aliases: Record<string, string>): Group {
  const mine = row.group_members.find((m: any) => m.user_id === uid)?.id as string | undefined;
  const id = (memberId: string) => (memberId === mine ? ME : memberId);
  const byMember = (rows: any[]) => Object.fromEntries(rows.map((r) => [id(r.member_id), Number(r.amount)]));
  return {
    id: row.id,
    name: row.name,
    emoji: row.emoji ?? '👥',
    baseCurrency: row.base_currency,
    startsOn: row.starts_on,
    endsOn: row.ends_on,
    inviteCode: row.invite_code,
    myMemberId: mine,
    members: [...row.group_members]
      .sort((a: any, b: any) => (a.joined_at < b.joined_at ? -1 : 1))
      .map((m: any) => ({ id: id(m.id), name: m.display_name, hue: m.hue, guest: !m.user_id, role: m.role, alias: m.user_id ? aliases[m.user_id] : undefined })),
    expenses: row.expenses
      .filter((e: any) => !e.deleted_at)
      .sort((a: any, b: any) => (a.created_at < b.created_at ? -1 : 1))
      .map((e: any) => ({
        id: e.id,
        description: e.description,
        category: e.category ?? 'otros',
        amount: Number(e.amount),
        currency: e.currency,
        rate: e.exchange_rate ? Number(e.exchange_rate) : 1,
        rateLabel: e.rate_source ? (RATE_LABELS[e.rate_source] ?? null) : null,
        rateSource: e.rate_source,
        payers: byMember(e.expense_payers),
        split: byMember(e.expense_shares),
        splitMode: e.split_type === 'percentage' ? 'pct' : e.split_type,
        spentOn: e.spent_on,
        source: e.source,
      })),
    settlements: [...row.settlements]
      .sort((a: any, b: any) => (a.created_at < b.created_at ? -1 : 1))
      .map((s: any) => ({ id: s.id, from: id(s.from_member), to: id(s.to_member), amount: Number(s.amount), method: s.method, paidOn: s.paid_on })),
  };
}

function authLinkError(cb: AuthCallback, exchangeError?: string): string {
  const text = `${cb.errorCode ?? ''} ${cb.error ?? ''} ${exchangeError ?? ''}`.toLowerCase();
  if (text.includes('expired') || text.includes('otp')) return 'El link venció o ya se usó. Pedí uno nuevo desde "Entrar con email".';
  if (text.includes('verifier')) return 'Abrí el link en el mismo navegador donde lo pediste, o entrá con el código del mail.';
  return `No pudimos completar el ingreso${cb.error ? `: ${cb.error}` : ''}. Probá de nuevo.`;
}

function RemoteStoreProvider({ children }: { children: ReactNode }) {
  const sb = supabase!;
  const [ready, setReady] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [profile, setProfile] = useState<Profile>(defaultProfile);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(false);
  const { toast, flash } = useToast();
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const groupsRef = useRef(groups);
  useEffect(() => {
    groupsRef.current = groups;
  }, [groups]);

  // Sesión: la guardada al abrir y los cambios (ingreso, salida, renovación).
  useEffect(() => {
    sb.auth.getSession().then(({ data, error }) => {
      setUid(data.session?.user.id ?? null);
      setEmail(data.session?.user.email ?? null);
      setReady(true);
      // Volvió de un link de ingreso y no hay sesión: decir por qué en vez de quedar en el inicio.
      if (authCallback && !data.session) flash(authLinkError(authCallback, error?.message), 'error');
    });
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      setUid(session?.user.id ?? null);
      setEmail(session?.user.email ?? null);
    });
    return () => data.subscription.unsubscribe();
  }, [sb, flash]);

  const refresh = useCallback(async () => {
    if (!uid) return;
    setLoading(true);
    try {
      const [{ data: prof }, { data: rows, error }, { data: rates }] = await Promise.all([
        sb.from('profiles').select('display_name, alias, default_currency, username').eq('id', uid).maybeSingle(),
        sb.from('groups').select(GROUP_SELECT).is('archived_at', null).order('created_at', { ascending: false }),
        sb.from('exchange_rates').select('currency, kind, rate, fetched_at'),
      ]);
      if (error) throw error;
      if (rates) setStoredRates(rates as StoredRate[]);
      if (prof) {
        setProfile((p) => ({
          ...p,
          name: prof.display_name ?? '',
          alias: prof.alias ?? '',
          preferredCurrency: prof.default_currency === 'USD' ? 'USD' : 'ARS',
          username: prof.username ?? null,
        }));
      }
      const userIds = [...new Set((rows ?? []).flatMap((g) => g.group_members.map((m) => m.user_id)).filter((x): x is string => !!x && x !== uid))];
      const aliases: Record<string, string> = {};
      if (userIds.length) {
        const { data: others } = await sb.from('profiles').select('id, alias').in('id', userIds);
        for (const o of others ?? []) if (o.alias) aliases[o.id] = o.alias;
      }
      setGroups((rows ?? []).map((r) => mapGroup(r, uid, aliases)));
    } catch (e) {
      flash(e instanceof Error ? e.message : 'No pudimos cargar tus grupos.', 'error');
    } finally {
      setLoading(false);
    }
  }, [sb, uid, flash]);

  // Al entrar, cargar todo; y recargar cuando otro miembro cambia algo (tiempo real).
  useEffect(() => {
    if (!uid) return;
    // Primera carga apenas hay sesión (fuera del render del efecto).
    let t: ReturnType<typeof setTimeout> | undefined = setTimeout(refresh, 0);
    const later = () => {
      clearTimeout(t);
      t = setTimeout(refresh, 400);
    };
    const channel = sb.channel('cambios-de-grupos');
    for (const table of ['groups', 'group_members', 'expenses', 'expense_shares', 'settlements']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, later);
    }
    channel.subscribe();
    return () => {
      clearTimeout(t);
      sb.removeChannel(channel);
    };
  }, [sb, uid, refresh]);

  const rpc = useCallback(
    async <T,>(fn: string, args: Record<string, unknown>): Promise<T> => {
      const { data, error } = await sb.rpc(fn, args);
      if (error) throw new Error(error.message);
      return data as T;
    },
    [sb],
  );

  /** 'yo' → id real de miembro en ese grupo. */
  const dbId = useCallback((groupId: string, memberId: string) => {
    if (memberId !== ME) return memberId;
    const g = groupsRef.current.find((x) => x.id === groupId);
    if (!g?.myMemberId) throw new Error('No sos miembro de este grupo.');
    return g.myMemberId;
  }, []);
  const remap = useCallback(
    (groupId: string, o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [dbId(groupId, k), v])),
    [dbId],
  );
  /** Argumentos comunes de create_expense y update_expense. */
  const expenseArgs = useCallback(
    (groupId: string, e: Omit<Expense, 'id'>) => {
      const g = groupsRef.current.find((x) => x.id === groupId);
      const foreign = !!g && e.currency !== g.baseCurrency;
      return {
        p_description: e.description,
        p_amount: e.amount,
        p_currency: e.currency,
        p_split_type: e.splitMode === 'pct' ? 'percentage' : e.splitMode,
        p_payers: remap(groupId, e.payers),
        p_shares: remap(groupId, e.split),
        p_exchange_rate: foreign ? e.rate : null,
        p_rate_source: foreign ? (e.rateSource ?? 'manual') : null,
        p_category: e.category,
        p_spent_on: e.spentOn,
      };
    },
    [remap],
  );

  const value = useMemo<Store>(
    () => ({
      mode: 'supabase',
      ready,
      signedIn: !!uid,
      email,
      profile,
      // Al cerrar sesión no se muestran los grupos de la sesión anterior.
      groups: uid ? groups : [],
      loading,
      toast,
      flash,
      refresh,
      signInLocal: () => {},
      signOut: async () => {
        await sb.auth.signOut();
      },
      updateProfile: (p) => {
        if (p.theme) setPref('theme', p.theme);
        setProfile((x) => {
          const next = { ...x, ...p };
          if (uid && ('name' in p || 'alias' in p || 'preferredCurrency' in p)) {
            // Guarda en la base medio segundo después de dejar de escribir.
            clearTimeout(saveTimer.current);
            saveTimer.current = setTimeout(async () => {
              const { error } = await sb
                .from('profiles')
                .update({ display_name: next.name.trim() || 'Sin nombre', alias: next.alias || null, default_currency: next.preferredCurrency })
                .eq('id', uid);
              if (error) flash('No pudimos guardar tu perfil.', 'error');
            }, 500);
          }
          return next;
        });
      },
      createGroup: async (g) => {
        const id = await rpc<string>('create_group', {
          p_name: g.name,
          p_emoji: g.emoji,
          p_base_currency: g.baseCurrency,
          p_starts_on: g.startsOn,
          p_ends_on: g.endsOn,
        });
        await refresh();
        return id;
      },
      addGuest: async (groupId, name) => {
        await rpc('add_guest', { p_group: groupId, p_display_name: name });
        await refresh();
      },
      addExpense: async (groupId, e) => {
        await rpc('create_expense', { p_group: groupId, ...expenseArgs(groupId, e) });
        await refresh();
      },
      updateExpense: async (groupId, expenseId, e) => {
        await rpc('update_expense', { p_expense: expenseId, ...expenseArgs(groupId, e) });
        await refresh();
      },
      deleteExpense: async (_groupId, expenseId) => {
        await rpc('delete_expense', { p_expense: expenseId });
        await refresh();
      },
      addSettlement: async (groupId, t) => {
        await rpc('record_settlement', {
          p_group: groupId,
          p_from: dbId(groupId, t.from),
          p_to: dbId(groupId, t.to),
          p_amount: t.amount,
          p_method: t.method,
          p_paid_on: t.paidOn,
        });
        await refresh();
      },
    }),
    [ready, uid, email, profile, groups, loading, toast, flash, refresh, sb, rpc, expenseArgs, dbId],
  );
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export const StoreProvider = isSupabaseConfigured ? RemoteStoreProvider : LocalStoreProvider;

export function useStore(): Store {
  const s = useContext(StoreContext);
  if (!s) throw new Error('useStore fuera de StoreProvider');
  return s;
}

export function useGroup(id: string | undefined): Group | undefined {
  return useStore().groups.find((g) => g.id === id);
}

/** Nombre corto para mostrar: "Vos" para el usuario, el primer nombre para el resto. */
export function shortName(m: Member | undefined): string {
  if (!m) return '?';
  if (m.id === ME) return 'Vos';
  return m.name.trim().split(/\s+/)[0] || '?';
}

/** Nombre completo; para el usuario usa el del perfil. */
export function fullName(m: Member, profile: Profile): string {
  if (m.id === ME) return profile.name.trim() || m.name || 'Vos';
  return m.name;
}

export function initial(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase();
}
