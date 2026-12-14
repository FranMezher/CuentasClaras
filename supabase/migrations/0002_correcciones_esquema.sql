-- Cuentas Claras: correcciones al esquema inicial (checklist de backend, parte 1).

-- 1. Alta automática del perfil al registrarse.
--    Toma el nombre que mandan Google o Apple; si no hay, usa la parte del email antes de la @.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, display_name, avatar_url)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Sin nombre'
    ),
    new.raw_user_meta_data ->> 'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Usuarios que se registraron antes de este trigger.
insert into public.profiles (id, display_name)
select u.id, coalesce(nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Sin nombre')
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

-- 2. Pagos: cómo se pagó y en qué fecha. Nadie se paga a sí mismo.
alter table public.settlements
  add column method text not null default 'transfer' check (method in ('transfer', 'cash')),
  add column paid_on date not null default current_date,
  add constraint settlements_distinct_members check (from_member <> to_member);

-- 3. Cotización "ref": la que usa la app para el peso chileno y el real.
alter table public.expenses drop constraint expenses_rate_source_check;
alter table public.expenses add constraint expenses_rate_source_check
  check (rate_source in ('oficial', 'blue', 'ref', 'manual', 'guardado'));

-- 4. Miembros: color del avatar (tono 0-359) y rol.
alter table public.group_members
  add column hue smallint not null default 255 check (hue between 0 and 359),
  add column role text not null default 'member' check (role in ('admin', 'member'));

-- Quien creó cada grupo existente pasa a ser admin.
update public.group_members gm
set role = 'admin'
from public.groups g
where g.id = gm.group_id and gm.user_id = g.created_by;

-- Un miembro con gastos no se puede borrar: antes se borraban en cascada sus pagos
-- y partes, y los balances del grupo quedaban mal.
alter table public.expense_payers drop constraint expense_payers_member_id_fkey;
alter table public.expense_payers add constraint expense_payers_member_id_fkey
  foreign key (member_id) references public.group_members (id) on delete restrict;
alter table public.expense_shares drop constraint expense_shares_member_id_fkey;
alter table public.expense_shares add constraint expense_shares_member_id_fkey
  foreign key (member_id) references public.group_members (id) on delete restrict;

-- 5. Permisos más finos para miembros y grupos.
create function public.is_group_admin(gid uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from group_members
    where group_id = gid and user_id = auth.uid() and role = 'admin'
  );
$$;

drop policy "miembros de mis grupos" on public.group_members;

create policy "ver miembros de mis grupos" on public.group_members for select
  using (
    public.is_group_member(group_id)
    or exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid())
  );

-- Cualquier miembro puede sumar invitados sin cuenta.
-- Quien crea el grupo se agrega a sí mismo como admin.
-- Sumarse con el código de invitación va por una función (parte 3 del checklist).
create policy "sumar invitados o al creador" on public.group_members for insert
  with check (
    (user_id is null and role = 'member' and public.is_group_member(group_id))
    or (
      user_id = auth.uid()
      and role = 'admin'
      and exists (select 1 from groups g where g.id = group_id and g.created_by = auth.uid())
    )
  );

create policy "admins editan miembros" on public.group_members for update
  using (public.is_group_admin(group_id))
  with check (public.is_group_admin(group_id));

create policy "admins quitan miembros" on public.group_members for delete
  using (public.is_group_admin(group_id));

drop policy "editar mis grupos" on public.groups;
create policy "admins editan el grupo" on public.groups for update
  using (public.is_group_admin(id))
  with check (public.is_group_admin(id));

-- 6. Gastos borrados: la app y la API leen de esta vista, que los excluye.
--    security_invoker hace que la vista respete los permisos de quien consulta.
create view public.active_expenses with (security_invoker = true) as
  select * from public.expenses where deleted_at is null;

-- 7. Origen de cada gasto, e id externo para no duplicar lo que llega por la API.
alter table public.expenses
  add column source text not null default 'app' check (source in ('app', 'api')),
  add column external_id text check (char_length(external_id) <= 200),
  add constraint expenses_external_id_unique unique (group_id, external_id);

-- Índices para las búsquedas más comunes (Postgres no los crea solo para las claves foráneas).
create index group_members_user_id_idx on public.group_members (user_id);
create index expenses_group_id_idx on public.expenses (group_id) where deleted_at is null;
create index expense_payers_member_id_idx on public.expense_payers (member_id);
create index expense_shares_member_id_idx on public.expense_shares (member_id);
create index settlements_group_id_idx on public.settlements (group_id);
