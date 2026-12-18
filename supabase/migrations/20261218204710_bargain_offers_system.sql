-- Migration: Bargain / Make an Offer System
-- 1. Add listed_price, below_floor, admin_note, coupon_code to public.offers.
-- 2. Revoke direct anon INSERT on public.offers (only submit_offer RPC may insert).
-- 3. Add SECURITY DEFINER submit_offer(...) with validation, honeypot, rate limits,
--    and internal floor comparison without ever exposing floor price or below_floor.

alter table public.offers
  add column if not exists listed_price integer check (listed_price is null or listed_price > 0),
  add column if not exists below_floor boolean not null default false,
  add column if not exists admin_note text not null default '',
  add column if not exists coupon_code text;

create index if not exists idx_offers_phone_created
  on public.offers (phone, created_at desc);

create index if not exists idx_offers_created_at
  on public.offers (created_at desc);

-- Tighten offers: revoke direct anon INSERT and drop the public insert policy.
-- Admin (authenticated with is_admin()) keeps existing policy without loosening anything.
drop policy if exists "Public can submit pending offers" on public.offers;
revoke insert on public.offers from anon;

-- SECURITY DEFINER offer submission function
create or replace function public.submit_offer(
  p_car_slug text,
  p_name text,
  p_phone text,
  p_start_date date,
  p_end_date date,
  p_offered_price integer,
  p_honeypot text default '',
  p_coupon_code text default null
)
returns table (
  offer_id uuid,
  car_name text,
  listed_price integer,
  offered_price integer,
  start_date date,
  end_date date
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slug text := nullif(trim(coalesce(p_car_slug, '')), '');
  v_name text := trim(coalesce(p_name, ''));
  v_raw_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone10 text;
  v_today_ist date := (now() at time zone 'Asia/Kolkata')::date;
  v_car_id text;
  v_car_name text;
  v_listed_price integer;
  v_floor_price integer;
  v_below_floor boolean := false;
  v_site_hourly_count integer;
  v_phone_hourly_count integer;
  v_offer_id uuid;
  v_coupon text := nullif(upper(trim(coalesce(p_coupon_code, ''))), '');
begin
  -- 1. Honeypot check
  if nullif(trim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Unable to process your request.';
  end if;

  -- 2. Name validation
  if char_length(v_name) < 2 or char_length(v_name) > 100 then
    raise exception 'Please enter your name (2 to 100 characters).';
  end if;

  -- 3. 10-digit Indian mobile validation (allow optional leading 91 or 0)
  if char_length(v_raw_digits) = 12 and left(v_raw_digits, 2) = '91' then
    v_phone10 := substring(v_raw_digits from 3 for 10);
  elsif char_length(v_raw_digits) = 11 and left(v_raw_digits, 1) = '0' then
    v_phone10 := substring(v_raw_digits from 2 for 10);
  else
    v_phone10 := v_raw_digits;
  end if;

  if v_phone10 !~ '^[6-9][0-9]{9}$' then
    raise exception 'Please enter a valid 10-digit Indian mobile number.';
  end if;

  -- 4. Dates validation (IST today, return after pickup, max 60 days)
  if p_start_date is null or p_end_date is null then
    raise exception 'Please select both pickup and return dates.';
  end if;

  if p_start_date < v_today_ist then
    raise exception 'Pickup date cannot be in the past.';
  end if;

  if p_end_date <= p_start_date then
    raise exception 'Return date must be after the pickup date.';
  end if;

  if (p_end_date - p_start_date) > 60 then
    raise exception 'Rental duration cannot exceed 60 days.';
  end if;

  -- 5. Car existence & availability check
  if v_slug is null then
    raise exception 'Selected car is unavailable.';
  end if;

  select c.id, c.name, c.price_daily
  into v_car_id, v_car_name, v_listed_price
  from public.cars c
  where (c.slug = v_slug or c.id = v_slug)
    and c.available = true
  limit 1;

  if v_car_id is null then
    raise exception 'Selected car is unavailable.';
  end if;

  -- 6. Offered price validation (whole number between 1 and car's daily price)
  if p_offered_price is null or p_offered_price < 1 or p_offered_price > v_listed_price then
    raise exception 'Offered price must be between ₹1 and ₹% per day.', v_listed_price;
  end if;

  -- 7. Rate limiting: max 30/hr across site, max 3/hr per phone
  select count(*)
  into v_site_hourly_count
  from public.offers o
  where o.created_at >= now() - interval '1 hour';

  if v_site_hourly_count >= 30 then
    raise exception 'Too many offers right now. Please try again in a little while or message us on WhatsApp.';
  end if;

  select count(*)
  into v_phone_hourly_count
  from public.offers o
  where o.phone = v_phone10
    and o.created_at >= now() - interval '1 hour';

  if v_phone_hourly_count >= 3 then
    raise exception 'Too many offers from this mobile number. Please wait an hour or message us directly on WhatsApp.';
  end if;

  -- 8. Internal hidden floor comparison (never returned to client)
  select f.min_price_daily
  into v_floor_price
  from public.car_floor_prices f
  where f.car_id = v_car_id
  limit 1;

  if v_floor_price is not null and p_offered_price < v_floor_price then
    v_below_floor := true;
  else
    v_below_floor := false;
  end if;

  -- 9. Insert offer row
  insert into public.offers (
    car_id,
    name,
    phone,
    offered_price,
    listed_price,
    start_date,
    end_date,
    below_floor,
    coupon_code,
    status
  )
  values (
    v_car_id,
    v_name,
    v_phone10,
    p_offered_price,
    v_listed_price,
    p_start_date,
    p_end_date,
    v_below_floor,
    v_coupon,
    'pending'
  )
  returning id into v_offer_id;

  -- 10. Safe projection only (never return min_price_daily or below_floor)
  return query
  select
    v_offer_id,
    v_car_name,
    v_listed_price,
    p_offered_price,
    p_start_date,
    p_end_date;
end;
$$;

revoke all on function public.submit_offer(text, text, text, date, date, integer, text, text) from public;
grant execute on function public.submit_offer(text, text, text, date, date, integer, text, text) to anon, authenticated;
