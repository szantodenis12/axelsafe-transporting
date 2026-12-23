-- AXEL SAFE: configurare completă pentru un proiect Supabase NOU (migrările 0001–0004, în ordine).
-- Se lipește o singură dată în Supabase › SQL Editor › New query › Run.
-- Pe un proiect existent rulează doar migrările noi din supabase/migrations.


-- ════════════════ migrations/0001_crm.sql ════════════════

-- ============================================================================
-- AXEL SAFE TRANSPORTING — website CRM, migration 0001
-- Tables: leads, lead_events. Service-role access only (RLS on, no policies).
--
-- Run in the Supabase SQL editor or with `supabase db push`.
--
-- Planned evolution (do NOT build yet — keep v1 small):
--   * companies / contacts tables; leads.company_id + leads.contact_id FKs.
--     Dedupe by VAT number / e-mail domain when a second enquiry arrives.
--   * users table mirrored from auth.users with a role (dispatcher | admin);
--     leads.assigned_to becomes a uuid FK, lead_events.author becomes a uuid.
--     RLS policies per role replace the service-role-only model.
--   * shipments table once a quote is "won" (route, carrier, CMR, dates).
--   * update_lead_status(lead_id, status, author, note) RPC so the status
--     change and its event are written in one transaction.
-- ============================================================================

create extension if not exists pgcrypto;

-- ───────────────────────── Enums ─────────────────────────
create type public.lead_type as enum ('quote', 'carrier');

-- One enum for both pipelines; the CHECK constraint below restricts per type.
--   quote:   new → reviewing → quoted → won | lost
--   carrier: new → reviewing → approved | rejected
--   both:    spam
create type public.lead_status as enum (
  'new', 'reviewing', 'quoted', 'won', 'lost', 'approved', 'rejected', 'spam'
);

create type public.lead_event_kind as enum ('created', 'status_changed', 'note', 'assigned');

-- ───────────────────────── leads ─────────────────────────
create table public.leads (
  id              uuid primary key default gen_random_uuid(),
  request_id      uuid not null unique,                    -- returned to the browser (analytics event_id)
  type            public.lead_type not null,
  status          public.lead_status not null default 'new',

  -- common contact columns (searchable / future FK targets)
  company_name    text not null check (char_length(company_name) between 1 and 160),
  contact_person  text not null check (char_length(contact_person) between 1 and 120),
  email           text not null check (char_length(email) between 3 and 254),
  phone           text not null check (char_length(phone) between 6 and 40),

  -- type-specific fields, validated by the app (zod) before insert
  --   quote:   pickupLocation, deliveryLocation, cargoDescription, weight?, pickupDate?, deliveryDate?, additional?
  --   carrier: country, fleetSize?, vehicleTypes, regions?, message?
  details         jsonb not null default '{}'::jsonb,
  consent_at      timestamptz not null default now(),      -- GDPR consent checkbox timestamp

  -- attribution / audit (no raw IP — sha256 with salt)
  source          text check (source is null or char_length(source) <= 300),
  utm             jsonb,
  locale          text check (locale is null or char_length(locale) <= 10),
  ip_hash         text check (ip_hash is null or char_length(ip_hash) = 64),
  user_agent      text check (user_agent is null or char_length(user_agent) <= 500),

  assigned_to     text check (assigned_to is null or char_length(assigned_to) <= 80),

  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),

  constraint leads_status_matches_type check (
    status = 'spam'
    or (type = 'quote'   and status in ('new', 'reviewing', 'quoted', 'won', 'lost'))
    or (type = 'carrier' and status in ('new', 'reviewing', 'approved', 'rejected'))
  )
);

comment on table  public.leads is 'Website enquiries (transport quotes + carrier partnerships). Service-role only.';
comment on column public.leads.details is 'Type-specific submitted fields (camelCase keys, validated by the app).';
comment on column public.leads.ip_hash is 'sha256(salt:ip) — never store a raw IP address.';

create index leads_created_at_idx   on public.leads (created_at desc);
create index leads_type_status_idx  on public.leads (type, status, created_at desc);
create index leads_email_idx        on public.leads (lower(email));
create index leads_company_idx      on public.leads (lower(company_name));
create index leads_assigned_idx     on public.leads (assigned_to) where assigned_to is not null;

-- ───────────────────────── lead_events ─────────────────────────
create table public.lead_events (
  id           uuid primary key default gen_random_uuid(),
  lead_id      uuid not null references public.leads (id) on delete cascade,
  kind         public.lead_event_kind not null,
  from_status  public.lead_status,
  to_status    public.lead_status,
  note         text check (note is null or char_length(note) <= 2000),
  author       text not null default 'system' check (char_length(author) between 1 and 80),
  created_at   timestamptz not null default now(),

  constraint lead_events_status_shape check (
    (kind = 'status_changed' and to_status is not null)
    or (kind = 'created' and to_status is not null)
    or (kind in ('note', 'assigned') and from_status is null and to_status is null)
  ),
  constraint lead_events_note_required check (kind <> 'note' or (note is not null and char_length(note) > 0))
);

comment on table public.lead_events is 'Append-only history: creation, status changes, internal notes, assignments.';

create index lead_events_lead_idx on public.lead_events (lead_id, created_at);

-- ───────────────────────── updated_at trigger ─────────────────────────
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger leads_set_updated_at
  before update on public.leads
  for each row execute function public.set_updated_at();

-- ───────────────────────── Security ─────────────────────────
-- RLS enabled with NO policies: anon and authenticated roles get nothing.
-- The app uses the service-role key server-side only (bypasses RLS).
alter table public.leads       enable row level security;
alter table public.lead_events enable row level security;

revoke all on table public.leads       from anon, authenticated;
revoke all on table public.lead_events from anon, authenticated;


-- ════════════════ migrations/0002_crm_v2.sql ════════════════

-- ============================================================================
-- AXEL SAFE TRANSPORTING — website CRM, migration 0002 (CRM v2)
--
-- Additive and idempotent; safe to run on a database that already has 0001 and data.
-- No column is dropped, no row is rewritten except defaults for new columns.
--
--   * admin_users: per-user CRM accounts (scrypt hash), role admin | dispatcher
--   * lead type "callback" (Vă sunăm noi)
--   * leads: source_channel, assigned_user_id, created_by, first_response_at,
--            next_action_at/_note, offered_price / carrier_cost / currency,
--            lost_reason / lost_note, vat_number, phone_key (generated),
--            carrier_checks, anaf, approved_at
--   * company_name / email / phone / consent_at become nullable (quick quote,
--     callback and manually entered leads do not have all of them)
--   * lead_events: author_id + new event kinds
--
-- Note on enums: values added with ADD VALUE cannot be *used* in the same
-- transaction (Supabase SQL editor / db push run one transaction). The CHECK
-- constraints below therefore compare `type::text` / `kind::text`, which never
-- resolves the new enum labels at migration time.
-- ============================================================================

-- ───────────────────────── Enum values ─────────────────────────
alter type public.lead_type add value if not exists 'callback';

alter type public.lead_event_kind add value if not exists 'follow_up';
alter type public.lead_event_kind add value if not exists 'economics';
alter type public.lead_event_kind add value if not exists 'verification';
alter type public.lead_event_kind add value if not exists 'anaf_lookup';

-- ───────────────────────── admin_users ─────────────────────────
create table if not exists public.admin_users (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 1 and 80),
  -- stored lower-case; unique constraint (not just an index) so upsert(on_conflict=email) works
  email          text not null unique check (char_length(email) between 3 and 254 and email = lower(email)),
  role           text not null default 'dispatcher' check (role in ('admin', 'dispatcher')),
  -- scrypt$<N>$<r>$<p>$<salt b64>$<hash b64> — written by scripts/create-admin-user.ts
  password_hash  text not null check (password_hash like 'scrypt$%'),
  active         boolean not null default true,
  -- cont principal: may edit finalized orders / invoices (see migrations/0005_admin_owner.sql)
  owner          boolean not null default false,
  last_login_at  timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

comment on table public.admin_users is 'CRM accounts (dispatchers / admins). Service-role only; password hashes never leave the server.';

drop trigger if exists admin_users_set_updated_at on public.admin_users;
create trigger admin_users_set_updated_at
  before update on public.admin_users
  for each row execute function public.set_updated_at();

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated;

-- ───────────────────────── leads: relax columns ─────────────────────────
-- Quick quotes / callbacks have no company or e-mail; manual leads may have no phone or consent.
-- Existing CHECKs (char_length …) still apply when a value is present (NULL passes a CHECK).
alter table public.leads alter column company_name drop not null;
alter table public.leads alter column email        drop not null;
alter table public.leads alter column phone        drop not null;
alter table public.leads alter column consent_at   drop not null;

-- ───────────────────────── leads: new columns ─────────────────────────
alter table public.leads add column if not exists source_channel    text not null default 'site';
alter table public.leads add column if not exists assigned_user_id  uuid references public.admin_users (id) on delete set null;
alter table public.leads add column if not exists created_by        uuid references public.admin_users (id) on delete set null;
alter table public.leads add column if not exists first_response_at timestamptz;
alter table public.leads add column if not exists next_action_at    timestamptz;
alter table public.leads add column if not exists next_action_note  text;
alter table public.leads add column if not exists offered_price     numeric(12, 2);
alter table public.leads add column if not exists carrier_cost      numeric(12, 2);
alter table public.leads add column if not exists currency          text;
alter table public.leads add column if not exists lost_reason       text;
alter table public.leads add column if not exists lost_note         text;
alter table public.leads add column if not exists vat_number        text;
alter table public.leads add column if not exists carrier_checks    jsonb not null default '{}'::jsonb;
alter table public.leads add column if not exists anaf              jsonb;
alter table public.leads add column if not exists approved_at       timestamptz;
-- Last 9 digits of the phone: "0744 123 456" = "+40 744 123 456". Used for duplicate detection.
alter table public.leads add column if not exists phone_key text
  generated always as (nullif(right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 9), '')) stored;

comment on column public.leads.assigned_to      is 'Owner display name (denormalised; v1 rows only have this). The owner is assigned_user_id.';
comment on column public.leads.assigned_user_id is 'Owner (admin_users.id). "Preiau" sets it to the current user.';
comment on column public.leads.first_response_at is 'First status change out of new, or first internal note.';
comment on column public.leads.carrier_checks   is '{license|cmr|vehicleDocs|companyActive: {at, by, byId}} — all four required before approved.';
comment on column public.leads.anaf             is 'Last ANAF VAT web service (v9) snapshot for vat_number.';

-- ───────────────────────── leads: constraints ─────────────────────────
alter table public.leads drop constraint if exists leads_source_channel_check;
alter table public.leads add  constraint leads_source_channel_check
  check (source_channel in ('site', 'phone', 'email', 'whatsapp', 'exchange', 'referral', 'other'));

alter table public.leads drop constraint if exists leads_currency_check;
alter table public.leads add  constraint leads_currency_check check (currency is null or currency in ('EUR', 'RON'));

alter table public.leads drop constraint if exists leads_money_check;
alter table public.leads add  constraint leads_money_check
  check ((offered_price is null or offered_price >= 0) and (carrier_cost is null or carrier_cost >= 0));

alter table public.leads drop constraint if exists leads_lost_reason_check;
alter table public.leads add  constraint leads_lost_reason_check
  check (lost_reason is null or lost_reason in ('price', 'no_truck', 'no_reply', 'deadline', 'other'));

alter table public.leads drop constraint if exists leads_text_lengths_check;
alter table public.leads add  constraint leads_text_lengths_check check (
  (next_action_note is null or char_length(next_action_note) <= 500)
  and (lost_note is null or char_length(lost_note) <= 1000)
  and (vat_number is null or char_length(vat_number) between 2 and 20)
);

-- A lead must have at least one way to reach the person.
alter table public.leads drop constraint if exists leads_contactable_check;
alter table public.leads add  constraint leads_contactable_check check (email is not null or phone is not null);

-- Status per type, now including callback (new → reviewing → won | lost, spam).
alter table public.leads drop constraint if exists leads_status_matches_type;
alter table public.leads add  constraint leads_status_matches_type check (
  status = 'spam'
  or (type::text = 'quote'    and status in ('new', 'reviewing', 'quoted', 'won', 'lost'))
  or (type::text = 'carrier'  and status in ('new', 'reviewing', 'approved', 'rejected'))
  or (type::text = 'callback' and status in ('new', 'reviewing', 'won', 'lost'))
);

-- ───────────────────────── leads: indexes ─────────────────────────
create index if not exists leads_assigned_user_idx on public.leads (assigned_user_id, created_at desc);
create index if not exists leads_next_action_idx   on public.leads (next_action_at) where next_action_at is not null;
create index if not exists leads_phone_key_idx     on public.leads (phone_key) where phone_key is not null;
create index if not exists leads_vat_idx           on public.leads (vat_number) where vat_number is not null;
create index if not exists leads_channel_idx       on public.leads (source_channel, created_at desc);
create index if not exists leads_approved_carriers_idx on public.leads (approved_at desc) where status = 'approved';

-- ───────────────────────── lead_events ─────────────────────────
alter table public.lead_events add column if not exists author_id uuid references public.admin_users (id) on delete set null;

-- 0001 only allowed note/assigned without statuses; the new kinds behave the same way.
alter table public.lead_events drop constraint if exists lead_events_status_shape;
alter table public.lead_events add  constraint lead_events_status_shape check (
  (kind::text in ('status_changed', 'created') and to_status is not null)
  or (kind::text not in ('status_changed', 'created') and from_status is null and to_status is null)
);

create index if not exists lead_events_author_idx on public.lead_events (author_id) where author_id is not null;

-- RLS stays on with no policies (set in 0001); only the service role reads/writes.


-- ════════════════ migrations/0003_tms.sql ════════════════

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


-- ════════════════ migrations/0004_accounting_role.sql ════════════════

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

