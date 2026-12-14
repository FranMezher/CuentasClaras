-- Cuentas Claras: esquema inicial del MVP.
-- Montos en centavos (bigint) para evitar errores de redondeo.

-- Perfil de cada usuario registrado.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  avatar_url text,
  alias text,                      -- alias bancario para cobrar
  default_currency text not null default 'ARS',
  created_at timestamptz not null default now()
);

-- Un grupo: una salida, el depto, un viaje, etc.
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  emoji text,
  base_currency text not null default 'ARS',
  starts_on date,
  ends_on date,
  invite_code text not null unique default substr(md5(random()::text), 1, 12),
  default_split jsonb,             -- división por defecto del grupo
  archived_at timestamptz,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

-- Miembros del grupo. user_id vacío = invitado sin cuenta (solo nombre).
create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid references auth.users (id) on delete set null,
  display_name text not null,
  joined_at timestamptz not null default now(),
  unique (group_id, user_id)
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  description text not null,
  amount bigint not null check (amount > 0),
  currency text not null,
  exchange_rate numeric,           -- cuántas unidades de la moneda base vale 1 unidad de esta moneda
  rate_source text check (rate_source in ('oficial', 'blue', 'manual', 'guardado')),
  category text,
  split_type text not null check (split_type in ('equal', 'percentage', 'shares', 'exact')),
  spent_on date not null default current_date,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Quién pagó y cuánto (permite varios pagadores).
create table public.expense_payers (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  amount bigint not null check (amount > 0),
  primary key (expense_id, member_id)
);

-- Cuánto le toca a cada uno.
create table public.expense_shares (
  expense_id uuid not null references public.expenses (id) on delete cascade,
  member_id uuid not null references public.group_members (id) on delete cascade,
  amount bigint not null check (amount >= 0),
  share numeric,                   -- porcentaje o partes, según split_type
  primary key (expense_id, member_id)
);

-- Pagos para saldar deudas.
create table public.settlements (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  from_member uuid not null references public.group_members (id),
  to_member uuid not null references public.group_members (id),
  amount bigint not null check (amount > 0),
  currency text not null,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now()
);

-- Última cotización guardada, para usar si la API no responde.
create table public.exchange_rates (
  currency text not null,
  kind text not null check (kind in ('oficial', 'blue')),
  rate numeric not null,           -- pesos por 1 unidad de la moneda
  fetched_at timestamptz not null default now(),
  primary key (currency, kind)
);

-- Seguridad: cada usuario ve solo los grupos donde es miembro.
alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_payers enable row level security;
alter table public.expense_shares enable row level security;
alter table public.settlements enable row level security;
alter table public.exchange_rates enable row level security;

create function public.is_group_member(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from group_members where group_id = gid and user_id = auth.uid());
$$;

create policy "perfil propio" on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy "perfiles de compañeros" on public.profiles for select using (
  exists (select 1 from group_members a join group_members b on a.group_id = b.group_id
          where a.user_id = auth.uid() and b.user_id = profiles.id));

create policy "ver mis grupos" on public.groups for select using (public.is_group_member(id) or created_by = auth.uid());
create policy "crear grupo" on public.groups for insert with check (created_by = auth.uid());
create policy "editar mis grupos" on public.groups for update using (public.is_group_member(id));

create policy "miembros de mis grupos" on public.group_members for all
  using (public.is_group_member(group_id) or exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid()))
  with check (public.is_group_member(group_id) or exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid()));

create policy "gastos de mis grupos" on public.expenses for all
  using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));

create policy "pagadores de mis grupos" on public.expense_payers for all
  using (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)))
  with check (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)));

create policy "partes de mis grupos" on public.expense_shares for all
  using (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)))
  with check (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)));

create policy "pagos de mis grupos" on public.settlements for all
  using (public.is_group_member(group_id)) with check (public.is_group_member(group_id));

create policy "cotizaciones visibles" on public.exchange_rates for select using (auth.uid() is not null);
