-- Registro con email, usuario y contraseña.
-- El usuario es único, en minúsculas: letras, números, punto y guion bajo (3 a 20).
-- Se manda al registrarse en los metadatos (`username`) y el trigger lo guarda en el perfil.

alter table public.profiles
  add column username text
  constraint profiles_username_formato check (username ~ '^[a-z0-9_.]{3,20}$');

create unique index profiles_username_key on public.profiles (username);

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_username text := lower(trim(new.raw_user_meta_data ->> 'username'));
begin
  if v_username !~ '^[a-z0-9_.]{3,20}$' then
    v_username := null;
  end if;
  insert into public.profiles (id, display_name, avatar_url, username)
  values (
    new.id,
    coalesce(
      nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
      nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
      v_username,
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Sin nombre'
    ),
    new.raw_user_meta_data ->> 'avatar_url',
    v_username
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

-- Para avisar en el registro si el usuario ya está tomado (solo dice sí o no).
create function public.username_available(p_username text) returns boolean
language sql stable security definer set search_path = '' as $$
  select lower(trim(p_username)) ~ '^[a-z0-9_.]{3,20}$'
     and not exists (select 1 from public.profiles where username = lower(trim(p_username)));
$$;

revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
