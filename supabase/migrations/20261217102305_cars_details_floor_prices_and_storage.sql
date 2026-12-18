-- Migration: Move min_price_daily to admin-only car_floor_prices,
-- expand cars metadata columns, and configure Storage buckets & policies.
-- Safe to run on an existing project that already applied supabase/schema.sql.

-- ============================================================================
-- 1. Create admin-only car_floor_prices table & migrate min_price_daily
-- ============================================================================
create table if not exists public.car_floor_prices (
  car_id text primary key references public.cars(id) on delete cascade,
  min_price_daily integer not null check (min_price_daily > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_car_floor_prices_updated_at on public.car_floor_prices;
create trigger trg_car_floor_prices_updated_at
  before update on public.car_floor_prices
  for each row execute function public.set_updated_at();

alter table public.car_floor_prices enable row level security;

-- Public (`anon`) must have zero access to car_floor_prices
revoke all on public.car_floor_prices from anon, authenticated;
grant select, insert, update, delete on public.car_floor_prices to authenticated;

drop policy if exists "Admin full access on car_floor_prices" on public.car_floor_prices;
create policy "Admin full access on car_floor_prices"
  on public.car_floor_prices
  for all
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- Move existing min_price_daily data out of public.cars and drop the column
drop view if exists public.public_cars;

do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'cars'
      and column_name = 'min_price_daily'
  ) then
    insert into public.car_floor_prices (car_id, min_price_daily)
    select id, min_price_daily
    from public.cars
    where min_price_daily is not null
    on conflict (car_id) do update
      set min_price_daily = excluded.min_price_daily;

    alter table public.cars drop column min_price_daily;
  end if;
end
$$;

-- ============================================================================
-- 2. Add missing detail columns to public.cars
-- ============================================================================
alter table public.cars
  add column if not exists slug text,
  add column if not exists tagline text not null default '',
  add column if not exists gallery_urls text[] not null default '{}',
  add column if not exists transmission text not null default '',
  add column if not exists fuel_type text not null default '',
  add column if not exists mileage text not null default '',
  add column if not exists kilometer_limit text not null default 'Unlimited Kms',
  add column if not exists pickup text not null default '24/7 Nizampet Hub / Doorstep',
  add column if not exists hourly_rate integer not null default 149,
  add column if not exists included text[] not null default '{}',
  add column if not exists faqs jsonb not null default '[]'::jsonb;

update public.cars
set
  slug = coalesce(nullif(slug, ''), id),
  transmission = coalesce(nullif(transmission, ''), gearbox),
  fuel_type = coalesce(nullif(fuel_type, ''), fuel)
where slug is null
   or slug = ''
   or transmission = ''
   or fuel_type = '';

alter table public.cars
  alter column slug set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'cars_slug_key'
      and conrelid = 'public.cars'::regclass
  ) then
    alter table public.cars add constraint cars_slug_key unique (slug);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'cars_hourly_rate_check'
      and conrelid = 'public.cars'::regclass
  ) then
    alter table public.cars add constraint cars_hourly_rate_check check (hourly_rate > 0);
  end if;
end
$$;

-- Now that min_price_daily is in car_floor_prices, anon can safely SELECT from cars
grant select on public.cars to anon;

-- ============================================================================
-- 3. Storage buckets: car-photos (public read, admin write) & owner-photos (private, public insert only)
-- ============================================================================
insert into storage.buckets (id, name, public)
values
  ('car-photos', 'car-photos', true),
  ('owner-photos', 'owner-photos', false)
on conflict (id) do update
  set public = excluded.public;

-- car-photos: public read
drop policy if exists "Public can read car-photos" on storage.objects;
create policy "Public can read car-photos"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'car-photos');

-- car-photos: admin write (insert/update/delete)
drop policy if exists "Admin can insert car-photos" on storage.objects;
create policy "Admin can insert car-photos"
  on storage.objects
  for insert
  to authenticated
  with check (bucket_id = 'car-photos' and public.is_admin());

drop policy if exists "Admin can update car-photos" on storage.objects;
create policy "Admin can update car-photos"
  on storage.objects
  for update
  to authenticated
  using (bucket_id = 'car-photos' and public.is_admin())
  with check (bucket_id = 'car-photos' and public.is_admin());

drop policy if exists "Admin can delete car-photos" on storage.objects;
create policy "Admin can delete car-photos"
  on storage.objects
  for delete
  to authenticated
  using (bucket_id = 'car-photos' and public.is_admin());

-- owner-photos: private bucket, public insert only
drop policy if exists "Public can upload owner-photos" on storage.objects;
create policy "Public can upload owner-photos"
  on storage.objects
  for insert
  to anon
  with check (bucket_id = 'owner-photos');

-- owner-photos: admin full access
drop policy if exists "Admin full access on owner-photos" on storage.objects;
create policy "Admin full access on owner-photos"
  on storage.objects
  for all
  to authenticated
  using (bucket_id = 'owner-photos' and public.is_admin())
  with check (bucket_id = 'owner-photos' and public.is_admin());
