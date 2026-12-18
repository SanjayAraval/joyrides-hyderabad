-- Migration: List Your Car (Owner Applications) System
-- 1. Extend public.owner_applications (city, note, admin_note, upload_folder, year range 2000..next year).
-- 2. Revoke direct anon INSERT on public.owner_applications and drop public insert policy.
-- 3. Add SECURITY DEFINER submit_owner_application(...) with strict validation, photo path checks, and rate limits.
-- 4. Tighten private storage bucket owner-photos: 5 MB max, jpeg/png/webp only, anon INSERT-only under UUID folder.

alter table public.owner_applications
  add column if not exists city text not null default '',
  add column if not exists note text not null default '',
  add column if not exists admin_note text not null default '',
  add column if not exists upload_folder text;

-- Replace legacy 2005..2030 year constraint with 2000..2100 (submit_owner_application enforces 2000..next year IST)
alter table public.owner_applications
  drop constraint if exists owner_applications_year_check;

alter table public.owner_applications
  add constraint owner_applications_year_check check (year >= 2000 and year <= 2100);

create index if not exists idx_owner_applications_phone_created
  on public.owner_applications (phone, created_at desc);

create index if not exists idx_owner_applications_created_at
  on public.owner_applications (created_at desc);

-- Tighten owner_applications: revoke direct anon INSERT and drop the public insert policy.
-- Existing Admin full access policy remains untouched.
drop policy if exists "Public can submit owner applications" on public.owner_applications;
revoke insert on public.owner_applications from anon;

-- Tighten private owner-photos bucket settings (5 MB limit, jpeg/png/webp MIME types only)
update storage.buckets
set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']::text[]
where id = 'owner-photos';

-- Tighten anon INSERT-only storage policy on owner-photos to UUID folder + allowed image extensions
drop policy if exists "Public can upload owner-photos" on storage.objects;
create policy "Public can upload owner-photos"
  on storage.objects
  for insert
  to anon
  with check (
    bucket_id = 'owner-photos'
    and name ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[a-z0-9._-]+\.(jpe?g|png|webp)$'
  );

-- SECURITY DEFINER owner application submission function
create or replace function public.submit_owner_application(
  p_upload_folder text,
  p_owner_name text,
  p_phone text,
  p_car_model text,
  p_year integer,
  p_expected_price integer,
  p_city text,
  p_note text default '',
  p_photo_paths text[] default '{}',
  p_consent boolean default false,
  p_honeypot text default ''
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_folder text := lower(trim(coalesce(p_upload_folder, '')));
  v_name text := trim(coalesce(p_owner_name, ''));
  v_raw_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone10 text;
  v_model text := trim(coalesce(p_car_model, ''));
  v_city text := trim(coalesce(p_city, ''));
  v_note text := trim(coalesce(p_note, ''));
  v_max_year integer := extract(year from (now() at time zone 'Asia/Kolkata'))::integer + 1;
  v_paths text[] := coalesce(p_photo_paths, '{}'::text[]);
  v_clean_paths text[] := '{}'::text[];
  v_path text;
  v_clean_path text;
  v_site_hourly_count integer;
  v_phone_daily_count integer;
  v_application_id uuid;
begin
  -- 1. Honeypot check
  if nullif(trim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Unable to process your request.';
  end if;

  -- 2. Consent check
  if p_consent is distinct from true then
    raise exception 'Consent is required before submitting an application.';
  end if;

  -- 3. UUID upload folder check
  if v_folder !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Invalid upload session reference.';
  end if;

  -- 4. Owner name & car model & city/area & note validation
  if char_length(v_name) < 2 or char_length(v_name) > 100 then
    raise exception 'Please enter your name (2 to 100 characters).';
  end if;

  if char_length(v_model) < 2 or char_length(v_model) > 100 then
    raise exception 'Please enter the car make and model (2 to 100 characters).';
  end if;

  if char_length(v_city) < 2 or char_length(v_city) > 120 then
    raise exception 'Please enter your city or Hyderabad area (2 to 120 characters).';
  end if;

  if char_length(v_note) > 500 then
    raise exception 'Short note cannot exceed 500 characters.';
  end if;

  -- 5. 10-digit Indian mobile validation (allow optional leading 91 or 0)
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

  -- 6. Year & expected price validation
  if p_year is null or p_year < 2000 or p_year > v_max_year then
    raise exception 'Car manufacturing year must be between 2000 and %.', v_max_year;
  end if;

  if p_expected_price is null or p_expected_price < 1 or p_expected_price > 500000 then
    raise exception 'Expected price per day must be between ₹1 and ₹5,00,000.';
  end if;

  -- 7. Photo paths validation (max 5, inside UUID folder, allowed extension)
  if coalesce(array_length(v_paths, 1), 0) > 5 then
    raise exception 'You can attach up to 5 photos maximum.';
  end if;

  foreach v_path in array v_paths loop
    v_clean_path := trim(coalesce(v_path, ''));
    if position('..' in v_clean_path) > 0
      or v_clean_path !~* ('^' || v_folder || '/[a-z0-9._-]+\.(jpe?g|png|webp)$') then
      raise exception 'Invalid photo path or unsupported file extension.';
    end if;
    v_clean_paths := array_append(v_clean_paths, v_clean_path);
  end loop;

  -- 8. Rate limiting: max 20/hr across site, max 2/day per phone
  select count(*)
  into v_site_hourly_count
  from public.owner_applications oa
  where oa.created_at >= now() - interval '1 hour';

  if v_site_hourly_count >= 20 then
    raise exception 'Too many applications right now. Please try again shortly or message us on WhatsApp.';
  end if;

  select count(*)
  into v_phone_daily_count
  from public.owner_applications oa
  where oa.phone = v_phone10
    and oa.created_at >= now() - interval '24 hours';

  if v_phone_daily_count >= 2 then
    raise exception 'You have reached the daily limit for applications from this mobile number. Please message us directly on WhatsApp.';
  end if;

  -- 9. Insert application row
  insert into public.owner_applications (
    owner_name,
    phone,
    car_model,
    year,
    expected_price,
    city,
    note,
    photo_urls,
    upload_folder,
    consent,
    status
  )
  values (
    v_name,
    v_phone10,
    v_model,
    p_year,
    p_expected_price,
    v_city,
    v_note,
    v_clean_paths,
    v_folder,
    true,
    'pending'
  )
  returning id into v_application_id;

  return v_application_id;
end;
$$;

revoke all on function public.submit_owner_application(
  text, text, text, text, integer, integer, text, text, text[], boolean, text
) from public;

grant execute on function public.submit_owner_application(
  text, text, text, text, integer, integer, text, text, text[], boolean, text
) to anon, authenticated;
