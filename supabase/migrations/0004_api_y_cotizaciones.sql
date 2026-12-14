-- Cuentas Claras: API pública con tokens personales y cotizaciones (checklist, partes 5 y 6).
--
-- La API no usa la clave secreta de Supabase: cada función api_* recibe el token
-- del usuario, lo valida acá adentro y actúa en su nombre con las mismas funciones
-- private.* que usa la app. Sin un token válido no hacen nada.

-- ---------------------------------------------------------------- tokens

create table public.api_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  prefix text not null,                -- primeros caracteres, para reconocerlo en la lista
  token_hash text not null unique,     -- sha256 del token; el token en sí no se guarda
  scopes text[] not null,
  last_used_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.api_tokens enable row level security;
create policy "mis tokens" on public.api_tokens for select using (user_id = auth.uid());

-- Pedidos por token y por minuto, para limitar el uso.
create table private.api_usage (
  token_id uuid not null references public.api_tokens (id) on delete cascade,
  window_start timestamptz not null,
  requests int not null default 0,
  primary key (token_id, window_start)
);

create function private.token_hash(p_token text) returns text
language sql immutable as $$
  select encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex');
$$;

-- Valida el token, el permiso pedido y el límite de 60 pedidos por minuto.
-- Devuelve el usuario dueño del token.
create function private.authenticate_token(p_token text, p_scope text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_token api_tokens;
  v_count int;
begin
  select * into v_token from api_tokens where token_hash = private.token_hash(p_token) and revoked_at is null;
  if v_token.id is null then
    perform private.fail('invalid_token', 'Token inválido o revocado.');
  end if;
  if p_scope is not null and not (p_scope = any (v_token.scopes)) then
    perform private.fail('insufficient_scope', format('El token no tiene el permiso %s.', p_scope));
  end if;

  insert into private.api_usage (token_id, window_start, requests)
  values (v_token.id, date_trunc('minute', now()), 1)
  on conflict (token_id, window_start) do update set requests = private.api_usage.requests + 1
  returning requests into v_count;
  if v_count > 60 then
    perform private.fail('rate_limited', 'Demasiados pedidos: el máximo es 60 por minuto.');
  end if;
  delete from private.api_usage where token_id = v_token.id and window_start < now() - interval '10 minutes';

  update api_tokens set last_used_at = now() where id = v_token.id;
  return v_token.user_id;
end;
$$;

-- Crea un token para el usuario logueado. El token completo se devuelve solo esta vez.
create function public.create_api_token(
  p_name text,
  p_scopes text[] default array['groups:read', 'expenses:read', 'expenses:write']
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_token text;
  v_id uuid;
begin
  if auth.uid() is null then
    perform private.fail('not_authenticated', 'Tenés que iniciar sesión.');
  end if;
  if coalesce(trim(p_name), '') = '' or char_length(trim(p_name)) > 60 then
    perform private.fail('invalid_name', 'Ponele un nombre al token (hasta 60 caracteres).');
  end if;
  if p_scopes is null or cardinality(p_scopes) = 0
     or not (p_scopes <@ array['groups:read', 'expenses:read', 'expenses:write', 'settlements:write']) then
    perform private.fail('invalid_scope', 'Permisos válidos: groups:read, expenses:read, expenses:write, settlements:write.');
  end if;
  if (select count(*) from api_tokens where user_id = auth.uid() and revoked_at is null) >= 20 then
    perform private.fail('conflict', 'Llegaste al máximo de 20 tokens activos. Revocá alguno.');
  end if;

  -- 244 bits aleatorios (dos UUID v4).
  v_token := 'cc_live_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  insert into api_tokens (user_id, name, prefix, token_hash, scopes)
  values (auth.uid(), trim(p_name), left(v_token, 16), private.token_hash(v_token), p_scopes)
  returning id into v_id;
  return jsonb_build_object('id', v_id, 'name', trim(p_name), 'token', v_token, 'prefix', left(v_token, 16), 'scopes', to_jsonb(p_scopes));
end;
$$;

create function public.revoke_api_token(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update api_tokens set revoked_at = now() where id = p_id and user_id = auth.uid() and revoked_at is null;
  if not found then
    perform private.fail('not_found', 'No encontramos ese token.');
  end if;
end;
$$;

-- ---------------------------------------------------------------- cotizaciones

alter table public.exchange_rates drop constraint exchange_rates_kind_check;
alter table public.exchange_rates add constraint exchange_rates_kind_check check (kind in ('oficial', 'blue', 'ref'));

-- Unidades de p_base por 1 unidad de p_currency, con las cotizaciones guardadas
-- (pesos por unidad). Para el dólar usa p_kind (blue u oficial); para el resto, 'ref'.
-- Si la base no es el peso, calcula la cotización cruzada. Devuelve null si falta alguna.
create function private.resolve_rate(p_currency text, p_base text, p_kind text default 'blue')
returns table (rate numeric, rate_source text, fetched_at timestamptz)
language plpgsql stable security definer set search_path = public as $$
declare
  a numeric := 1;
  b numeric := 1;
  fa timestamptz;
  fb timestamptz;
begin
  if p_currency = p_base then
    return query select 1::numeric, null::text, null::timestamptz;
    return;
  end if;
  if p_currency <> 'ARS' then
    select r.rate, r.fetched_at into a, fa from exchange_rates r
    where r.currency = p_currency and r.kind = case when p_currency = 'USD' then coalesce(p_kind, 'blue') else 'ref' end;
  end if;
  if p_base <> 'ARS' then
    select r.rate, r.fetched_at into b, fb from exchange_rates r
    where r.currency = p_base and r.kind = case when p_base = 'USD' then coalesce(p_kind, 'blue') else 'ref' end;
  end if;
  if a is null or b is null or b = 0 then
    return query select null::numeric, null::text, null::timestamptz;
    return;
  end if;
  return query select a / b,
    case when p_currency = 'USD' or p_base = 'USD' then coalesce(p_kind, 'blue') else 'ref' end,
    least(fa, fb);
end;
$$;

-- ---------------------------------------------------------------- representación JSON

create function private.expense_json(p_expense uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', e.id,
    'description', e.description,
    'amount', e.amount,
    'currency', e.currency,
    'exchange_rate', e.exchange_rate,
    'rate_source', e.rate_source,
    'category', e.category,
    'split_type', e.split_type,
    'spent_on', e.spent_on,
    'source', e.source,
    'external_id', e.external_id,
    'created_at', e.created_at,
    'paid_by', coalesce((select jsonb_object_agg(p.member_id, p.amount) from expense_payers p where p.expense_id = e.id), '{}'::jsonb),
    'split', coalesce((select jsonb_object_agg(s.member_id, s.amount) from expense_shares s where s.expense_id = e.id), '{}'::jsonb)
  )
  from expenses e where e.id = p_expense;
$$;

create function private.group_json(p_actor uuid, p_group uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', g.id,
    'name', g.name,
    'emoji', g.emoji,
    'base_currency', g.base_currency,
    'starts_on', g.starts_on,
    'ends_on', g.ends_on,
    'members', (
      select jsonb_agg(jsonb_build_object(
        'id', m.id, 'display_name', m.display_name, 'is_guest', m.user_id is null,
        'is_me', m.user_id = p_actor, 'role', m.role) order by m.joined_at)
      from group_members m where m.group_id = g.id
    )
  )
  from groups g where g.id = p_group;
$$;

-- ---------------------------------------------------------------- funciones de la API (con token)

create function public.api_me(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, null);
begin
  return jsonb_build_object(
    'user_id', v_user,
    'display_name', (select display_name from profiles where id = v_user),
    'scopes', (select to_jsonb(scopes) from api_tokens where token_hash = private.token_hash(p_token))
  );
end;
$$;

create function public.api_groups(p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'groups:read');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', g.id, 'name', g.name, 'emoji', g.emoji, 'base_currency', g.base_currency,
      'starts_on', g.starts_on, 'ends_on', g.ends_on,
      'member_count', (select count(*) from group_members x where x.group_id = g.id),
      'my_member_id', m.id) order by g.created_at desc)
    from groups g join group_members m on m.group_id = g.id and m.user_id = v_user
    where g.archived_at is null
  ), '[]'::jsonb);
end;
$$;

create function public.api_group(p_token text, p_group uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'groups:read');
begin
  perform private.require_member(v_user, p_group);
  return private.group_json(v_user, p_group);
end;
$$;

-- Lo que la API necesita para calcular un gasto antes de guardarlo:
-- moneda base, miembros y la cotización guardada si el gasto es en otra moneda.
create function public.api_expense_context(p_token text, p_group uuid, p_currency text, p_kind text default 'blue') returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'expenses:write');
  v_me uuid;
  v_rate record;
  v_base text;
begin
  v_me := private.require_member(v_user, p_group);
  select base_currency into v_base from groups where id = p_group;
  select * into v_rate from private.resolve_rate(p_currency, v_base, p_kind);
  return jsonb_build_object(
    'base_currency', v_base,
    'my_member_id', v_me,
    'member_ids', (select jsonb_agg(id order by joined_at) from group_members where group_id = p_group),
    'rate', v_rate.rate,
    'rate_source', v_rate.rate_source,
    'rate_fetched_at', v_rate.fetched_at
  );
end;
$$;

create function public.api_expenses(p_token text, p_group uuid, p_before timestamptz default null, p_limit int default 50) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'expenses:read');
begin
  perform private.require_member(v_user, p_group);
  return coalesce((
    select jsonb_agg(private.expense_json(x.id) order by x.created_at desc)
    from (
      select id, created_at from expenses
      where group_id = p_group and deleted_at is null and (p_before is null or created_at < p_before)
      order by created_at desc
      limit least(greatest(coalesce(p_limit, 50), 1), 100)
    ) x
  ), '[]'::jsonb);
end;
$$;

create function public.api_create_expense(
  p_token text, p_group uuid, p_description text, p_amount bigint, p_currency text, p_split_type text,
  p_payers jsonb, p_shares jsonb, p_exchange_rate numeric default null, p_rate_source text default null,
  p_category text default null, p_spent_on date default null, p_external_id text default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'expenses:write');
  v_existing boolean;
  v_id uuid;
begin
  v_existing := p_external_id is not null
    and exists (select 1 from expenses where group_id = p_group and external_id = p_external_id);
  v_id := private.create_expense(v_user, p_group, p_description, p_amount, p_currency, p_exchange_rate,
    p_rate_source, p_category, p_split_type, p_spent_on, p_payers, p_shares, 'api', p_external_id);
  return private.expense_json(v_id) || jsonb_build_object('created', not v_existing);
end;
$$;

create function public.api_delete_expense(p_token text, p_expense uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'expenses:write');
begin
  perform private.delete_expense(v_user, p_expense);
end;
$$;

create function public.api_balances(p_token text, p_group uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'expenses:read');
begin
  return jsonb_build_object(
    'base_currency', (select base_currency from groups where id = p_group),
    'members', coalesce((
      select jsonb_agg(jsonb_build_object('member_id', b.member_id, 'display_name', b.display_name,
                                          'is_guest', b.is_guest, 'net', b.net))
      from private.group_balances(v_user, p_group) b
    ), '[]'::jsonb)
  );
end;
$$;

create function public.api_record_settlement(
  p_token text, p_group uuid, p_from uuid, p_to uuid, p_amount bigint, p_method text default 'transfer', p_paid_on date default null
) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_user uuid := private.authenticate_token(p_token, 'settlements:write');
  v_id uuid;
begin
  v_id := private.record_settlement(v_user, p_group, p_from, p_to, p_amount, p_method, p_paid_on);
  return (select jsonb_build_object('id', id, 'from', from_member, 'to', to_member, 'amount', amount,
                                    'currency', currency, 'method', method, 'paid_on', paid_on)
          from settlements where id = v_id);
end;
$$;

revoke all on all functions in schema private from public, anon, authenticated;
