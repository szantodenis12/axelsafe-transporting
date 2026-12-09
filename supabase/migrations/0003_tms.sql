-- 0003 — Platforma de transport (TMS): cotații, comenzi, CMR, facturi, parteneri, flotă, task-uri…
--
-- Un singur tabel generic de înregistrări (`tms_records`), cu tipul în `kind` și câmpurile în `data` (jsonb).
-- Volumele unei case de expediții (sute–mii de înregistrări pe an) permit filtrarea și rapoartele în aplicație;
-- schema per modul trăiește în cod (src/lib/tms/kinds.ts, validată cu zod), deci un câmp nou nu cere migrare.
--
--   tms_records   — orice entitate (kind = 'order' | 'quote' | 'client' | 'carrier' | 'invoice' | …)
--   tms_events    — istoricul fiecărei înregistrări (creare, editare, status, documente) = „Log-uri”
--   tms_counters  — serii de numerotare (AXLP-1, AXF-0001 …), incrementate atomic prin tms_next_number()
--   storage: bucket privat `tms-files` pentru documente încărcate (CMR semnat, POD, facturi primite)
--
-- Acces: doar server-side cu service role (RLS activ, fără politici = blocat pentru anon / authenticated).

create table if not exists public.tms_records (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null check (kind ~ '^[a-z_]{2,40}$'),
  number      text,                                   -- seria + numărul documentului, unde există
  status      text,
  title       text,                                   -- eticheta afișată în liste / căutare
  data        jsonb not null default '{}'::jsonb,
  search      text not null default '',               -- text normalizat pentru căutare (fără diacritice, lowercase)
  archived    boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid references public.admin_users (id) on delete set null,
  updated_by  uuid references public.admin_users (id) on delete set null
);

create index if not exists tms_records_kind_created on public.tms_records (kind, created_at desc);
create index if not exists tms_records_kind_status  on public.tms_records (kind, status);
create unique index if not exists tms_records_kind_number on public.tms_records (kind, number) where number is not null;
create index if not exists tms_records_data on public.tms_records using gin (data jsonb_path_ops);

create table if not exists public.tms_events (
  id          uuid primary key default gen_random_uuid(),
  record_id   uuid not null references public.tms_records (id) on delete cascade,
  kind        text not null,
  action      text not null,                          -- created | updated | status | note | file | document | deleted …
  message     text,
  changes     jsonb,
  author      text,
  author_id   uuid references public.admin_users (id) on delete set null,
  at          timestamptz not null default now()
);
create index if not exists tms_events_record on public.tms_events (record_id, at desc);
create index if not exists tms_events_at on public.tms_events (at desc);

create table if not exists public.tms_counters (
  series      text primary key,                       -- ex. 'order', 'invoice', 'quote', 'cmr'
  prefix      text not null default '',
  next_value  bigint not null default 1 check (next_value > 0),
  pad         int not null default 0 check (pad between 0 and 10),
  updated_at  timestamptz not null default now()
);

-- Atomic: returns the formatted number and advances the counter (creates the series on first use).
create or replace function public.tms_next_number(p_series text, p_prefix text default '', p_pad int default 0)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_prefix text;
  v_value  bigint;
  v_pad    int;
begin
  insert into public.tms_counters (series, prefix, next_value, pad)
  values (p_series, coalesce(p_prefix, ''), 1, coalesce(p_pad, 0))
  on conflict (series) do nothing;

  update public.tms_counters
     set next_value = next_value + 1, updated_at = now()
   where series = p_series
  returning prefix, next_value - 1, pad into v_prefix, v_value, v_pad;

  return v_prefix || case when v_pad > 0 then lpad(v_value::text, v_pad, '0') else v_value::text end;
end;
$$;

alter table public.tms_records  enable row level security;
alter table public.tms_events   enable row level security;
alter table public.tms_counters enable row level security;

revoke all on function public.tms_next_number(text, text, int) from public, anon, authenticated;

-- Private bucket for uploaded documents (served to the admin through short-lived signed URLs).
insert into storage.buckets (id, name, public, file_size_limit)
values ('tms-files', 'tms-files', false, 26214400)
on conflict (id) do nothing;
