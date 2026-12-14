// Estado de la app en memoria. Cuando se conecte Supabase (etapas 2 a 5 del plan),
// estas acciones pasan a leer y escribir en la base; las pantallas no cambian.
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';

import type { SplitMode } from '@/lib/expense';
import type { CategoryId } from '@/lib/categories';
import type { Currency } from '@/lib/format';
import { AVATAR_HUES, type ThemePreference } from '@/theme/theme';

export const ME = 'yo';

export type Member = { id: string; name: string; hue: number; guest: boolean; alias?: string };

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
  /** En moneda base, en centavos. */
  payers: Record<string, number>;
  split: Record<string, number>;
  splitMode: SplitMode;
  spentOn: string;
};

export type Settlement = {
  id: string;
  from: string;
  to: string;
  amount: number;
  method: 'transfer' | 'cash';
  paidOn: string;
};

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
};

export type Profile = { name: string; alias: string; preferredCurrency: 'ARS' | 'USD'; theme: ThemePreference };

type State = { signedIn: boolean; profile: Profile; groups: Group[] };

const newId = (p: string) => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const inviteCode = () =>
  Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');

type Store = State & {
  signIn: () => void;
  signOut: () => void;
  updateProfile: (p: Partial<Profile>) => void;
  createGroup: (g: Pick<Group, 'name' | 'emoji' | 'baseCurrency' | 'startsOn' | 'endsOn'>) => string;
  addGuest: (groupId: string, name: string) => void;
  addExpense: (groupId: string, e: Omit<Expense, 'id'>) => void;
  addSettlement: (groupId: string, s: Omit<Settlement, 'id'>) => void;
  toast: string | null;
  flash: (msg: string) => void;
};

const StoreContext = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>({
    signedIn: false,
    profile: { name: '', alias: '', preferredCurrency: 'ARS', theme: 'system' },
    groups: [],
  });
  const [toast, setToast] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const flash = useCallback((msg: string) => {
    clearTimeout(timer.current);
    setToast(msg);
    timer.current = setTimeout(() => setToast(null), 2200);
  }, []);

  const updateGroup = useCallback((id: string, fn: (g: Group) => Group) => {
    setState((s) => ({ ...s, groups: s.groups.map((g) => (g.id === id ? fn(g) : g)) }));
  }, []);

  const value = useMemo<Store>(
    () => ({
      ...state,
      toast,
      flash,
      signIn: () => setState((s) => ({ ...s, signedIn: true })),
      signOut: () => setState((s) => ({ ...s, signedIn: false })),
      updateProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
      createGroup: (g) => {
        const id = newId('g');
        const group: Group = {
          ...g,
          id,
          inviteCode: inviteCode(),
          members: [{ id: ME, name: '', hue: 255, guest: false }],
          expenses: [],
          settlements: [],
        };
        setState((s) => ({ ...s, groups: [group, ...s.groups] }));
        return id;
      },
      addGuest: (groupId, name) =>
        updateGroup(groupId, (g) => ({
          ...g,
          members: [
            ...g.members,
            { id: newId('m'), name, hue: AVATAR_HUES[g.members.length % AVATAR_HUES.length], guest: true },
          ],
        })),
      addExpense: (groupId, e) =>
        updateGroup(groupId, (g) => ({ ...g, expenses: [...g.expenses, { ...e, id: newId('e') }] })),
      addSettlement: (groupId, t) =>
        updateGroup(groupId, (g) => ({ ...g, settlements: [...g.settlements, { ...t, id: newId('p') }] })),
    }),
    [state, toast, flash, updateGroup],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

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
  if (m.id === ME) return profile.name.trim() || 'Vos';
  return m.name;
}

export function initial(name: string): string {
  return (name.trim()[0] ?? '?').toUpperCase();
}
