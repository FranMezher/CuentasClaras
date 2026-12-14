-- Cuentas Claras: funciones de la base (checklist de backend, parte 3).
--
-- Todo lo que escribe varias tablas a la vez pasa por acá, en una sola transacción,
-- con las mismas validaciones para la app y para la API pública.
--
-- Organización:
--   private.*  → la lógica. Recibe explícitamente quién actúa (p_actor). No se expone por la API de Supabase.
--   public.*   → envoltorios para la app: usan auth.uid() como actor.
--   (la API pública agrega sus propios envoltorios con token en la migración 0004)
--
-- Los errores salen con un código en el campo `hint` (not_found, invalid_amount,
-- split_mismatch, ...) y un mensaje en español listo para mostrar.

create schema if not exists private;
revoke all on schema private from public;

-- ---------------------------------------------------------------- utilidades

create function private.fail(p_code text, p_message text) returns void
language plpgsql as $$
begin
  raise exception using message = p_message, hint = p_code, errcode = 'P0001';
end;
$$;

-- 1234567 centavos en ARS → "$ 12.345,67".
create function private.money(p_cents bigint, p_currency text) returns text
language sql immutable as $$
  select (case p_currency when 'USD' then 'US$' when 'CLP' then 'CLP$' when 'BRL' then 'R$' else '$' end)
    || ' '
    || regexp_replace(translate(to_char(p_cents / 100.0, 'FM999,999,999,990.00'), ',.', '.,'), ',00$', '');
$$;

-- Devuelve el id de miembro de p_actor en el grupo, o falla.
create function private.require_member(p_actor uuid, p_group uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare
  v_member uuid;
begin
  if p_actor is null then
    perform private.fail('not_authenticated', 'Tenés que iniciar sesión.');
  end if;
  select id into v_member from group_members where group_id = p_group and user_id = p_actor;
  if v_member is null then
    perform private.fail('not_found', 'No encontramos el grupo, o no sos miembro.');
  end if;
  return v_member;
end;
$$;

create function private.is_uuid(p text) returns boolean
language sql immutable as $$
  select p ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
$$;

-- ---------------------------------------------------------------- grupos

create function private.create_group(
  p_actor uuid, p_name text, p_emoji text, p_base_currency text, p_starts_on date, p_ends_on date
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid;
  v_name text;
begin
  if p_actor is null then
    perform private.fail('not_authenticated', 'Tenés que iniciar sesión.');
  end if;
  if coalesce(trim(p_name), '') = '' then
    perform private.fail('invalid_name', 'Ponele un nombre al grupo.');
  end if;
  if coalesce(p_base_currency, '') not in ('ARS', 'USD', 'CLP', 'BRL') then
    perform private.fail('invalid_currency', 'La moneda tiene que ser ARS, USD, CLP o BRL.');
  end if;
  if p_starts_on is not null and p_ends_on is not null and p_ends_on < p_starts_on then
    perform private.fail('invalid_dates', 'La fecha de fin es anterior a la de inicio.');
  end if;

  select display_name into v_name from profiles where id = p_actor;

  insert into groups (name, emoji, base_currency, starts_on, ends_on, created_by)
  values (trim(p_name), p_emoji, p_base_currency, p_starts_on, p_ends_on, p_actor)
  returning id into v_group;

  insert into group_members (group_id, user_id, display_name, role)
  values (v_group, p_actor, coalesce(v_name, 'Sin nombre'), 'admin');

  return v_group;
end;
$$;

-- Lo que ve alguien que abre un link de invitación antes de unirse:
-- el grupo y los invitados sin cuenta, por si es uno de ellos.
create function private.group_preview(p_actor uuid, p_invite_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_group groups;
begin
  if p_actor is null then
    perform private.fail('not_authenticated', 'Tenés que iniciar sesión.');
  end if;
  select * into v_group from groups where invite_code = p_invite_code and archived_at is null;
  if v_group.id is null then
    perform private.fail('not_found', 'El link de invitación no es válido.');
  end if;
  return jsonb_build_object(
    'id', v_group.id,
    'name', v_group.name,
    'emoji', v_group.emoji,
    'member_count', (select count(*) from group_members where group_id = v_group.id),
    'already_member', exists (select 1 from group_members where group_id = v_group.id and user_id = p_actor),
    'guests', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'display_name', display_name) order by joined_at)
      from group_members where group_id = v_group.id and user_id is null
    ), '[]'::jsonb)
  );
end;
$$;

-- Unirse con el código de invitación. Con p_claim_member, se queda con el lugar
-- de un invitado sin cuenta ("Soy Lucía"), con todos sus gastos.
create function private.join_group(p_actor uuid, p_invite_code text, p_claim_member uuid) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid;
  v_member uuid;
  v_count int;
  v_name text;
begin
  if p_actor is null then
    perform private.fail('not_authenticated', 'Tenés que iniciar sesión.');
  end if;
  select id into v_group from groups where invite_code = p_invite_code and archived_at is null;
  if v_group is null then
    perform private.fail('not_found', 'El link de invitación no es válido.');
  end if;
  if exists (select 1 from group_members where group_id = v_group and user_id = p_actor) then
    return v_group;
  end if;

  if p_claim_member is not null then
    update group_members set user_id = p_actor
    where id = p_claim_member and group_id = v_group and user_id is null
    returning id into v_member;
    if v_member is null then
      perform private.fail('conflict', 'Ese lugar ya lo tomó otra persona.');
    end if;
  else
    select count(*) into v_count from group_members where group_id = v_group;
    select display_name into v_name from profiles where id = p_actor;
    insert into group_members (group_id, user_id, display_name, hue)
    values (v_group, p_actor, coalesce(v_name, 'Sin nombre'), (array[255, 350, 150, 200, 40, 85, 300, 220, 30, 80])[1 + v_count % 10]);
  end if;
  return v_group;
end;
$$;

create function private.add_guest(p_actor uuid, p_group uuid, p_display_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_member uuid;
  v_count int;
begin
  perform private.require_member(p_actor, p_group);
  if coalesce(trim(p_display_name), '') = '' then
    perform private.fail('invalid_name', 'Escribí un nombre.');
  end if;
  if exists (select 1 from group_members where group_id = p_group and lower(display_name) = lower(trim(p_display_name))) then
    perform private.fail('conflict', format('%s ya está en el grupo.', trim(p_display_name)));
  end if;
  select count(*) into v_count from group_members where group_id = p_group;
  insert into group_members (group_id, display_name, hue)
  values (p_group, trim(p_display_name), (array[255, 350, 150, 200, 40, 85, 300, 220, 30, 80])[1 + v_count % 10])
  returning id into v_member;
  return v_member;
end;
$$;

-- ---------------------------------------------------------------- gastos

-- Valida y escribe quién pagó y cuánto le toca a cada uno.
-- p_payers y p_shares: {"<member_id>": centavos en moneda base}.
-- Los pagos tienen que sumar el total, y las partes también.
create function private.write_expense_lines(
  p_expense uuid, p_group uuid, p_total bigint, p_currency text, p_payers jsonb, p_shares jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare
  k text;
  v jsonb;
  amt bigint;
  sum_pay bigint := 0;
  sum_share bigint := 0;
begin
  if p_payers is null or jsonb_typeof(p_payers) <> 'object' or p_payers = '{}'::jsonb then
    perform private.fail('invalid_payers', 'Falta quién pagó.');
  end if;
  if p_shares is null or jsonb_typeof(p_shares) <> 'object' or p_shares = '{}'::jsonb then
    perform private.fail('invalid_split', 'Falta cómo se divide el gasto.');
  end if;

  for k, v in select * from jsonb_each(p_payers) loop
    if not private.is_uuid(k) or not exists (select 1 from group_members where id = k::uuid and group_id = p_group) then
      perform private.fail('invalid_member', format('%s no es miembro del grupo.', k));
    end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric) or (v #>> '{}')::numeric <= 0 then
      perform private.fail('invalid_amount', 'Los montos van en centavos: enteros y mayores que cero.');
    end if;
    amt := (v #>> '{}')::bigint;
    insert into expense_payers (expense_id, member_id, amount) values (p_expense, k::uuid, amt);
    sum_pay := sum_pay + amt;
  end loop;

  for k, v in select * from jsonb_each(p_shares) loop
    if not private.is_uuid(k) or not exists (select 1 from group_members where id = k::uuid and group_id = p_group) then
      perform private.fail('invalid_member', format('%s no es miembro del grupo.', k));
    end if;
    if jsonb_typeof(v) <> 'number' or (v #>> '{}')::numeric <> trunc((v #>> '{}')::numeric) or (v #>> '{}')::numeric < 0 then
      perform private.fail('invalid_amount', 'Los montos van en centavos: enteros y no negativos.');
    end if;
    amt := (v #>> '{}')::bigint;
    if amt > 0 then
      insert into expense_shares (expense_id, member_id, amount) values (p_expense, k::uuid, amt);
      sum_share := sum_share + amt;
    end if;
  end loop;

  if sum_pay <> p_total then
    perform private.fail('payers_mismatch', format('Los pagos suman %s y el total es %s.',
      private.money(sum_pay, p_currency), private.money(p_total, p_currency)));
  end if;
  if sum_share <> p_total then
    perform private.fail('split_mismatch', format('La división suma %s y el total es %s.',
      private.money(sum_share, p_currency), private.money(p_total, p_currency)));
  end if;
end;
$$;

-- Valida los datos de un gasto y devuelve el total en moneda base (centavos).
create function private.expense_total(
  p_group groups, p_description text, p_amount bigint, p_currency text, p_exchange_rate numeric,
  p_rate_source text, p_category text, p_split_type text
) returns bigint
language plpgsql immutable as $$
begin
  if coalesce(trim(p_description), '') = '' then
    perform private.fail('invalid_description', 'Falta la descripción.');
  end if;
  if p_amount is null or p_amount <= 0 then
    perform private.fail('invalid_amount', 'El monto tiene que ser mayor que cero (en centavos).');
  end if;
  if coalesce(p_currency, '') not in ('ARS', 'USD', 'CLP', 'BRL') then
    perform private.fail('invalid_currency', 'La moneda tiene que ser ARS, USD, CLP o BRL.');
  end if;
  if coalesce(p_split_type, '') not in ('equal', 'percentage', 'shares', 'exact') then
    perform private.fail('invalid_split', 'La división tiene que ser equal, percentage, shares o exact.');
  end if;
  if p_category is not null and p_category not in ('transporte', 'alojamiento', 'super', 'bebidas', 'comida', 'salidas', 'otros') then
    perform private.fail('invalid_category', 'Categoría desconocida.');
  end if;
  if p_rate_source is not null and p_rate_source not in ('oficial', 'blue', 'ref', 'manual', 'guardado') then
    perform private.fail('invalid_rate', 'Origen de cotización desconocido.');
  end if;
  if p_currency = p_group.base_currency then
    return p_amount;
  end if;
  if p_exchange_rate is null or p_exchange_rate <= 0 then
    perform private.fail('missing_rate', 'Falta el tipo de cambio.');
  end if;
  return round(p_amount * p_exchange_rate);
end;
$$;

create function private.create_expense(
  p_actor uuid, p_group uuid, p_description text, p_amount bigint, p_currency text,
  p_exchange_rate numeric, p_rate_source text, p_category text, p_split_type text, p_spent_on date,
  p_payers jsonb, p_shares jsonb, p_source text, p_external_id text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_group groups;
  v_expense uuid;
  v_total bigint;
  v_foreign boolean;
begin
  perform private.require_member(p_actor, p_group);

  -- El mismo external_id devuelve el gasto ya creado (la API puede reintentar sin duplicar).
  if p_external_id is not null then
    select id into v_expense from expenses where group_id = p_group and external_id = p_external_id;
    if v_expense is not null then
      return v_expense;
    end if;
  end if;

  select * into v_group from groups where id = p_group;
  v_total := private.expense_total(v_group, p_description, p_amount, p_currency, p_exchange_rate, p_rate_source, p_category, p_split_type);
  v_foreign := p_currency <> v_group.base_currency;

  insert into expenses (group_id, description, amount, currency, exchange_rate, rate_source, category,
                        split_type, spent_on, created_by, source, external_id)
  values (p_group, trim(p_description), p_amount, p_currency,
          case when v_foreign then p_exchange_rate end,
          case when v_foreign then coalesce(p_rate_source, 'manual') end,
          coalesce(p_category, 'otros'), p_split_type, coalesce(p_spent_on, current_date), p_actor,
          coalesce(p_source, 'app'), p_external_id)
  returning id into v_expense;

  perform private.write_expense_lines(v_expense, p_group, v_total, v_group.base_currency, p_payers, p_shares);
  return v_expense;
end;
$$;

create function private.update_expense(
  p_actor uuid, p_expense uuid, p_description text, p_amount bigint, p_currency text,
  p_exchange_rate numeric, p_rate_source text, p_category text, p_split_type text, p_spent_on date,
  p_payers jsonb, p_shares jsonb
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_group groups;
  v_total bigint;
  v_foreign boolean;
begin
  select g.* into v_group from groups g join expenses e on e.group_id = g.id where e.id = p_expense and e.deleted_at is null;
  if v_group.id is null then
    perform private.fail('not_found', 'No encontramos el gasto.');
  end if;
  perform private.require_member(p_actor, v_group.id);
  v_total := private.expense_total(v_group, p_description, p_amount, p_currency, p_exchange_rate, p_rate_source, p_category, p_split_type);
  v_foreign := p_currency <> v_group.base_currency;

  update expenses set
    description = trim(p_description), amount = p_amount, currency = p_currency,
    exchange_rate = case when v_foreign then p_exchange_rate end,
    rate_source = case when v_foreign then coalesce(p_rate_source, 'manual') end,
    category = coalesce(p_category, 'otros'), split_type = p_split_type,
    spent_on = coalesce(p_spent_on, spent_on)
  where id = p_expense;

  delete from expense_payers where expense_id = p_expense;
  delete from expense_shares where expense_id = p_expense;
  perform private.write_expense_lines(p_expense, v_group.id, v_total, v_group.base_currency, p_payers, p_shares);
end;
$$;

create function private.delete_expense(p_actor uuid, p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_group uuid;
begin
  select group_id into v_group from expenses where id = p_expense and deleted_at is null;
  if v_group is null then
    perform private.fail('not_found', 'No encontramos el gasto.');
  end if;
  perform private.require_member(p_actor, v_group);
  update expenses set deleted_at = now() where id = p_expense;
end;
$$;

-- ---------------------------------------------------------------- balances y pagos

-- Balance neto de cada miembro, en centavos de la moneda base: positivo, le deben; negativo, debe.
create function private.group_balances(p_actor uuid, p_group uuid)
returns table (member_id uuid, display_name text, user_id uuid, is_guest boolean, net bigint)
language plpgsql stable security definer set search_path = public as $$
begin
  perform private.require_member(p_actor, p_group);
  return query
  select m.id, m.display_name, m.user_id, m.user_id is null,
    (coalesce((select sum(p.amount) from expense_payers p join expenses e on e.id = p.expense_id
               where p.member_id = m.id and e.deleted_at is null), 0)
     - coalesce((select sum(s.amount) from expense_shares s join expenses e on e.id = s.expense_id
                 where s.member_id = m.id and e.deleted_at is null), 0)
     + coalesce((select sum(t.amount) from settlements t where t.from_member = m.id), 0)
     - coalesce((select sum(t.amount) from settlements t where t.to_member = m.id), 0))::bigint
  from group_members m
  where m.group_id = p_group
  order by m.joined_at;
end;
$$;

-- Registra un pago. No puede superar lo que el que paga debe ni lo que al otro le deben.
create function private.record_settlement(
  p_actor uuid, p_group uuid, p_from uuid, p_to uuid, p_amount bigint, p_method text, p_paid_on date
) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_currency text;
  v_from bigint;
  v_to bigint;
  v_max bigint;
  v_id uuid;
begin
  perform private.require_member(p_actor, p_group);
  if p_from = p_to then
    perform private.fail('invalid_member', 'Nadie se paga a sí mismo.');
  end if;
  if not exists (select 1 from group_members where id = p_from and group_id = p_group)
     or not exists (select 1 from group_members where id = p_to and group_id = p_group) then
    perform private.fail('invalid_member', 'Las dos personas tienen que ser del grupo.');
  end if;
  if p_amount is null or p_amount <= 0 then
    perform private.fail('invalid_amount', 'Ingresá cuánto pagaste.');
  end if;
  if coalesce(p_method, 'transfer') not in ('transfer', 'cash') then
    perform private.fail('invalid_method', 'El método tiene que ser transfer o cash.');
  end if;

  select base_currency into v_currency from groups where id = p_group;
  select b.net into v_from from private.group_balances(p_actor, p_group) b where b.member_id = p_from;
  select b.net into v_to from private.group_balances(p_actor, p_group) b where b.member_id = p_to;
  v_max := least(-v_from, v_to);
  if v_max <= 0 then
    perform private.fail('nothing_owed', 'No hay deuda entre estas dos personas.');
  end if;
  if p_amount > v_max then
    perform private.fail('exceeds_debt', format('No puede superar la deuda de %s.', private.money(v_max, v_currency)));
  end if;

  insert into settlements (group_id, from_member, to_member, amount, currency, created_by, method, paid_on)
  values (p_group, p_from, p_to, p_amount, v_currency, p_actor, coalesce(p_method, 'transfer'), coalesce(p_paid_on, current_date))
  returning id into v_id;
  return v_id;
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- envoltorios para la app (auth.uid())

create function public.create_group(
  p_name text, p_emoji text default null, p_base_currency text default 'ARS',
  p_starts_on date default null, p_ends_on date default null
) returns uuid
language sql security definer set search_path = '' as $$
  select private.create_group(auth.uid(), p_name, p_emoji, p_base_currency, p_starts_on, p_ends_on);
$$;

create function public.group_preview(p_invite_code text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select private.group_preview(auth.uid(), p_invite_code);
$$;

create function public.join_group(p_invite_code text, p_claim_member uuid default null) returns uuid
language sql security definer set search_path = '' as $$
  select private.join_group(auth.uid(), p_invite_code, p_claim_member);
$$;

create function public.add_guest(p_group uuid, p_display_name text) returns uuid
language sql security definer set search_path = '' as $$
  select private.add_guest(auth.uid(), p_group, p_display_name);
$$;

create function public.create_expense(
  p_group uuid, p_description text, p_amount bigint, p_currency text, p_split_type text,
  p_payers jsonb, p_shares jsonb, p_exchange_rate numeric default null, p_rate_source text default null,
  p_category text default null, p_spent_on date default null
) returns uuid
language sql security definer set search_path = '' as $$
  select private.create_expense(auth.uid(), p_group, p_description, p_amount, p_currency, p_exchange_rate,
    p_rate_source, p_category, p_split_type, p_spent_on, p_payers, p_shares, 'app', null);
$$;

create function public.update_expense(
  p_expense uuid, p_description text, p_amount bigint, p_currency text, p_split_type text,
  p_payers jsonb, p_shares jsonb, p_exchange_rate numeric default null, p_rate_source text default null,
  p_category text default null, p_spent_on date default null
) returns void
language sql security definer set search_path = '' as $$
  select private.update_expense(auth.uid(), p_expense, p_description, p_amount, p_currency, p_exchange_rate,
    p_rate_source, p_category, p_split_type, p_spent_on, p_payers, p_shares);
$$;

create function public.delete_expense(p_expense uuid) returns void
language sql security definer set search_path = '' as $$
  select private.delete_expense(auth.uid(), p_expense);
$$;

create function public.group_balances(p_group uuid)
returns table (member_id uuid, display_name text, user_id uuid, is_guest boolean, net bigint)
language sql stable security definer set search_path = '' as $$
  select * from private.group_balances(auth.uid(), p_group);
$$;

create function public.record_settlement(
  p_group uuid, p_from uuid, p_to uuid, p_amount bigint, p_method text default 'transfer', p_paid_on date default null
) returns uuid
language sql security definer set search_path = '' as $$
  select private.record_settlement(auth.uid(), p_group, p_from, p_to, p_amount, p_method, p_paid_on);
$$;

-- Las escrituras de gastos, pagos y miembros pasan por las funciones de arriba.
-- Se quitan los permisos de escritura directa para que nadie se saltee las validaciones
-- (leer sigue igual, con las políticas de siempre).
drop policy "gastos de mis grupos" on public.expenses;
create policy "ver gastos de mis grupos" on public.expenses for select using (public.is_group_member(group_id));

drop policy "pagadores de mis grupos" on public.expense_payers;
create policy "ver pagadores de mis grupos" on public.expense_payers for select
  using (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)));

drop policy "partes de mis grupos" on public.expense_shares;
create policy "ver partes de mis grupos" on public.expense_shares for select
  using (exists (select 1 from expenses e where e.id = expense_id and public.is_group_member(e.group_id)));

drop policy "pagos de mis grupos" on public.settlements;
create policy "ver pagos de mis grupos" on public.settlements for select using (public.is_group_member(group_id));

drop policy "crear grupo" on public.groups;
drop policy "sumar invitados o al creador" on public.group_members;
