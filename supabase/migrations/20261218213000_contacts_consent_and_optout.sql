-- Migration: Consent-based Contact Collection & Opt-Out Workflow
-- 1. Deduplicate and add unique(phone), optout_requested, optout_requested_at, opted_out_at on public.contacts.
-- 2. Revoke direct anon INSERT on public.contacts and drop public insert policy.
-- 3. Add private rate-limit tracking table public.contact_submission_events (no public/non-admin access).
-- 4. Add SECURITY DEFINER record_contact(...) and request_contact_optout(...) returning void.

-- Clean up any duplicate phone rows before enforcing uniqueness (keep opted_out / most recent row)
delete from public.contacts a
using public.contacts b
where a.phone = b.phone
  and a.id <> b.id
  and (
    (b.opted_out = true and a.opted_out = false)
    or (
      b.opted_out = a.opted_out
      and (b.updated_at, b.created_at, b.id::text) > (a.updated_at, a.created_at, a.id::text)
    )
  );

alter table public.contacts
  add column if not exists optout_requested boolean not null default false,
  add column if not exists optout_requested_at timestamptz,
  add column if not exists opted_out_at timestamptz;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'contacts_phone_key'
      and conrelid = 'public.contacts'::regclass
  ) then
    alter table public.contacts add constraint contacts_phone_key unique (phone);
  end if;
end
$$;

create index if not exists idx_contacts_consent_filter
  on public.contacts (consent, opted_out, optout_requested, created_at desc);

-- Tighten contacts: revoke direct anon INSERT and drop public insert policy.
-- Existing Admin full access policy remains untouched.
drop policy if exists "Public can insert contacts" on public.contacts;
revoke insert on public.contacts from anon;

-- Internal private table for rate-limiting RPC submissions without leaking phone existence
create table if not exists public.contact_submission_events (
  id uuid primary key default gen_random_uuid(),
  phone text not null,
  action text not null check (action in ('optin', 'optout')),
  created_at timestamptz not null default now()
);

create index if not exists idx_contact_events_phone_action_created
  on public.contact_submission_events (phone, action, created_at desc);

create index if not exists idx_contact_events_action_created
  on public.contact_submission_events (action, created_at desc);

alter table public.contact_submission_events enable row level security;
revoke all on public.contact_submission_events from anon, authenticated;

-- SECURITY DEFINER contact consent recorder (returns void — never reveals existing numbers)
create or replace function public.record_contact(
  p_name text,
  p_phone text,
  p_source text,
  p_consent boolean,
  p_honeypot text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text := trim(coalesce(p_name, ''));
  v_raw_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone10 text;
  v_source text := lower(trim(coalesce(p_source, '')));
  v_site_hourly_count integer;
  v_phone_hourly_count integer;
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

  -- 4. Allowed source validation
  if v_source not in ('booking', 'offer', 'owner', 'optin_page') then
    raise exception 'Invalid contact source.';
  end if;

  -- 5. Rate limiting: max 5/hr per phone, max 60/hr site-wide
  select count(*)
  into v_site_hourly_count
  from public.contact_submission_events e
  where e.action = 'optin'
    and e.created_at >= now() - interval '1 hour';

  if v_site_hourly_count >= 60 then
    raise exception 'Too many requests right now. Please try again shortly.';
  end if;

  select count(*)
  into v_phone_hourly_count
  from public.contact_submission_events e
  where e.phone = v_phone10
    and e.action = 'optin'
    and e.created_at >= now() - interval '1 hour';

  if v_phone_hourly_count >= 5 then
    raise exception 'Too many requests for this mobile number. Please try again later.';
  end if;

  insert into public.contact_submission_events (phone, action)
  values (v_phone10, 'optin');

  -- 6. Explicit consent gate: never create a marketing contact when consent is false
  if p_consent is distinct from true then
    return;
  end if;

  -- 7. Upsert by phone; NEVER flip an opted_out contact back to opted-in
  insert into public.contacts (
    name,
    phone,
    source,
    consent,
    consent_at,
    opted_out
  )
  values (
    v_name,
    v_phone10,
    v_source,
    true,
    now(),
    false
  )
  on conflict (phone) do update
    set
      name = excluded.name,
      source = excluded.source,
      consent = true,
      consent_at = now(),
      optout_requested = false
    where public.contacts.opted_out = false;
end;
$$;

revoke all on function public.record_contact(text, text, text, boolean, text) from public;
grant execute on function public.record_contact(text, text, text, boolean, text) to anon, authenticated;

-- SECURITY DEFINER opt-out request function (confirmation step for admin review)
create or replace function public.request_contact_optout(
  p_phone text,
  p_honeypot text default ''
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_raw_digits text := regexp_replace(coalesce(p_phone, ''), '\D', '', 'g');
  v_phone10 text;
  v_site_hourly_count integer;
  v_phone_hourly_count integer;
begin
  -- 1. Honeypot check
  if nullif(trim(coalesce(p_honeypot, '')), '') is not null then
    raise exception 'Unable to process your request.';
  end if;

  -- 2. 10-digit Indian mobile validation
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

  -- 3. Rate limit: max 3/hr per phone, 30/hr site-wide
  select count(*)
  into v_site_hourly_count
  from public.contact_submission_events e
  where e.action = 'optout'
    and e.created_at >= now() - interval '1 hour';

  if v_site_hourly_count >= 30 then
    raise exception 'Too many opt-out requests right now. Please message STOP to +91 89775 26726 on WhatsApp.';
  end if;

  select count(*)
  into v_phone_hourly_count
  from public.contact_submission_events e
  where e.phone = v_phone10
    and e.action = 'optout'
    and e.created_at >= now() - interval '1 hour';

  if v_phone_hourly_count >= 3 then
    raise exception 'Too many opt-out requests for this number. Please try again shortly or send STOP on WhatsApp.';
  end if;

  insert into public.contact_submission_events (phone, action)
  values (v_phone10, 'optout');

  -- Record pending optout_requested only if contact exists and isn't already opted out; never reveal existence
  update public.contacts
  set
    optout_requested = true,
    optout_requested_at = now()
  where phone = v_phone10
    and opted_out = false;
end;
$$;

revoke all on function public.request_contact_optout(text, text) from public;
grant execute on function public.request_contact_optout(text, text) to anon, authenticated;
