-- 0004 — accounting role: admin_users.role now allows 'admin' | 'dispatcher' | 'accounting'.
-- 'accounting' (Contabilitate) sees only the financial area (enforced in the app, src/lib/admin/access.ts).
-- Idempotent: drops whatever CHECK constraint currently restricts admin_users.role (name is auto-generated
-- as admin_users_role_check in 0002, but we look it up to be safe) and recreates it.
do $$
declare c text;
begin
  for c in
    select con.conname
    from pg_constraint con
    where con.conrelid = 'public.admin_users'::regclass
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%role%'
      and pg_get_constraintdef(con.oid) not ilike '%char_length%'
  loop
    execute format('alter table public.admin_users drop constraint %I', c);
  end loop;
end $$;

alter table public.admin_users
  add constraint admin_users_role_check check (role in ('admin', 'dispatcher', 'accounting'));

comment on column public.admin_users.role is 'admin | dispatcher | accounting (accounting = invoicing/finance area only)';
