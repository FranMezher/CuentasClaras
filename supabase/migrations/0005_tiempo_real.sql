-- Cuentas Claras: tiempo real (checklist, parte 4).
-- Publica los cambios de estas tablas para que la app se actualice sola cuando
-- otro miembro carga un gasto o un pago. Supabase Realtime respeta las políticas (RLS).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table
      public.groups, public.group_members, public.expenses, public.expense_shares, public.settlements;
  end if;
end;
$$;
