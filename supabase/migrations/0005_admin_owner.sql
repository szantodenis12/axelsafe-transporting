-- 0005 — "cont principal" (owner): only owners may modify finalized orders / paid invoices (enforced in the app, src/lib/tms/lock.ts).
-- If no user is flagged owner, the app treats the first-created admin as owner.
alter table public.admin_users add column if not exists owner boolean not null default false;
comment on column public.admin_users.owner is 'Cont principal: may edit finalized (locked) orders and invoices and may flag other owners.';
