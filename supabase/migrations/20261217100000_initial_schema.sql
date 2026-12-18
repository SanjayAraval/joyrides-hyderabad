-- Joyrides Self-Drive Car Rentals (Hyderabad) - Supabase Schema & RLS
-- Run this entire script once in Supabase Dashboard -> SQL Editor.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. Shared helpers
-- ============================================================================
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- Single-admin helper:
-- IMPORTANT: In Supabase Auth -> Providers -> Email (or Signups), disable
-- "Allow new users to sign up" so only the admin account(s) you create exist.
-- If you ever enable public customer signups later, change this to check:
--   coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false)
create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select auth.role() = 'authenticated';
$$;

-- ============================================================================
-- 2. Tables
-- ============================================================================

-- 2a. Cars (slug text ID matches fleetData.ts, e.g. 'hyundai-creta')
create table if not exists public.cars (
  id text primary key,
  name text not null,
  category text not null,
  image_url text not null,
  seats integer not null check (seats > 0),
  fuel text not null,
  gearbox text not null,
  price_daily integer not null check (price_daily > 0),
  price_weekly integer not null check (price_weekly > 0),
  price_monthly integer not null check (price_monthly > 0),
  min_price_daily integer not null check (min_price_daily > 0 and min_price_daily <= price_daily),
  available boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cars_sort_order on public.cars (sort_order, name);

drop trigger if exists trg_cars_updated_at on public.cars;
create trigger trg_cars_updated_at
  before update on public.cars
  for each row execute function public.set_updated_at();

-- 2b. Discounts
create table if not exists public.discounts (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  code text unique,
  type text not null check (type in ('percent', 'amount')),
  value numeric(10, 2) not null check (value > 0),
  applies_to text not null check (applies_to in ('all', 'category', 'car')),
  target text,
  starts_at timestamptz,
  ends_at timestamptz,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (
    (applies_to = 'all' and target is null)
    or (applies_to in ('category', 'car') and target is not null)
  ),
  check (ends_at is null or starts_at is null or ends_at >= starts_at)
);

create index if not exists idx_discounts_active_window
  on public.discounts (active, starts_at, ends_at);

drop trigger if exists trg_discounts_updated_at on public.discounts;
create trigger trg_discounts_updated_at
  before update on public.discounts
  for each row execute function public.set_updated_at();

-- 2c. Offers (customer rate negotiations)
create table if not exists public.offers (
  id uuid primary key default gen_random_uuid(),
  car_id text not null references public.cars(id) on delete cascade,
  name text not null,
  phone text not null,
  offered_price integer not null check (offered_price > 0),
  start_date date,
  end_date date,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create index if not exists idx_offers_car_status_created
  on public.offers (car_id, status, created_at desc);

drop trigger if exists trg_offers_updated_at on public.offers;
create trigger trg_offers_updated_at
  before update on public.offers
  for each row execute function public.set_updated_at();

-- 2d. Owner Applications (partner cars hosted with Joyrides)
create table if not exists public.owner_applications (
  id uuid primary key default gen_random_uuid(),
  owner_name text not null,
  phone text not null,
  car_model text not null,
  year integer not null check (year >= 2005 and year <= 2030),
  expected_price integer not null check (expected_price > 0),
  photo_urls text[] not null default '{}',
  consent boolean not null default false,
  status text not null default 'pending' check (status in ('pending', 'reviewing', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_owner_applications_status_created
  on public.owner_applications (status, created_at desc);

drop trigger if exists trg_owner_applications_updated_at on public.owner_applications;
create trigger trg_owner_applications_updated_at
  before update on public.owner_applications
  for each row execute function public.set_updated_at();

-- 2e. Contacts (WhatsApp / booking leads & opt-out tracking)
create table if not exists public.contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  phone text not null,
  source text not null default 'website',
  consent boolean not null default true,
  consent_at timestamptz not null default now(),
  opted_out boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_contacts_phone on public.contacts (phone);

drop trigger if exists trg_contacts_updated_at on public.contacts;
create trigger trg_contacts_updated_at
  before update on public.contacts
  for each row execute function public.set_updated_at();

-- ============================================================================
-- 3. Row Level Security (RLS) & Column-Level Privileges
-- ============================================================================

alter table public.cars enable row level security;
alter table public.discounts enable row level security;
alter table public.offers enable row level security;
alter table public.owner_applications enable row level security;
alter table public.contacts enable row level security;

-- Lock down default schema grants before applying least-privilege grants
revoke all on public.cars from anon, authenticated;
revoke all on public.discounts from anon, authenticated;
revoke all on public.offers from anon, authenticated;
revoke all on public.owner_applications from anon, authenticated;
revoke all on public.contacts from anon, authenticated;

-- CARS:
-- Public (`anon`) can SELECT every column EXCEPT `min_price_daily`.
-- Attempting `SELECT *` or `SELECT min_price_daily` as `anon` is rejected by Postgres.
grant select (
  id,
  name,
  category,
  image_url,
  seats,
  fuel,
  gearbox,
  price_daily,
  price_weekly,
  price_monthly,
  available,
  sort_order,
  created_at,
  updated_at
) on public.cars to anon;

-- Admin (`authenticated`) gets full access including `min_price_daily`.
grant select, insert, update, delete on public.cars to authenticated;

-- Safe convenience view for public queries (`select('*')` without `min_price_daily`)
create or replace view public.public_cars
with (security_invoker = true) as
select
  id,
  name,
  category,
  image_url,
  seats,
  fuel,
  gearbox,
  price_daily,
  price_weekly,
  price_monthly,
  available,
  sort_order,
  created_at,
  updated_at
from public.cars;

grant select on public.public_cars to anon, authenticated;

-- DISCOUNTS: Public read-only (active window enforced by RLS)
grant select on public.discounts to anon;
grant select, insert, update, delete on public.discounts to authenticated;

-- OFFERS, OWNER_APPLICATIONS, CONTACTS: Public insert-only; Admin full access
grant insert on public.offers to anon;
grant select, insert, update, delete on public.offers to authenticated;

grant insert on public.owner_applications to anon;
grant select, insert, update, delete on public.owner_applications to authenticated;

grant insert on public.contacts to anon;
grant select, insert, update, delete on public.contacts to authenticated;

-- ============================================================================
-- 4. RLS Policies
-- ============================================================================

-- CARS policies
drop policy if exists "Public can read available cars" on public.cars;
create policy "Public can read available cars"
  on public.cars
  for select
  to anon
  using (available = true);

drop policy if exists "Admin full access on cars" on public.cars;
create policy "Admin full access on cars"
  on public.cars
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- DISCOUNTS policies
drop policy if exists "Public can read active discounts" on public.discounts;
create policy "Public can read active discounts"
  on public.discounts
  for select
  to anon
  using (
    active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now())
  );

drop policy if exists "Admin full access on discounts" on public.discounts;
create policy "Admin full access on discounts"
  on public.discounts
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- OFFERS policies
drop policy if exists "Public can submit pending offers" on public.offers;
create policy "Public can submit pending offers"
  on public.offers
  for insert
  to anon
  with check (status = 'pending');

drop policy if exists "Admin full access on offers" on public.offers;
create policy "Admin full access on offers"
  on public.offers
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- OWNER_APPLICATIONS policies
drop policy if exists "Public can submit owner applications" on public.owner_applications;
create policy "Public can submit owner applications"
  on public.owner_applications
  for insert
  to anon
  with check (status = 'pending' and consent = true);

drop policy if exists "Admin full access on owner_applications" on public.owner_applications;
create policy "Admin full access on owner_applications"
  on public.owner_applications
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- CONTACTS policies
drop policy if exists "Public can insert contacts" on public.contacts;
create policy "Public can insert contacts"
  on public.contacts
  for insert
  to anon
  with check (opted_out = false);

drop policy if exists "Admin full access on contacts" on public.contacts;
create policy "Admin full access on contacts"
  on public.contacts
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());
