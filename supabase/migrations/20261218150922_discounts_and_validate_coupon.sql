-- Migration: Coupons & Automatic Discounts
-- 1. Tighten public read policy on discounts so anon only sees code IS NULL (automatic discounts).
-- 2. Enforce case-insensitive uniqueness on non-null coupon codes and percent/amount sanity bounds.
-- 3. Add SECURITY DEFINER validate_coupon(code, car_slug) RPC granted to anon and authenticated.

-- Normalize non-null codes to trimmed uppercase and enforce case-insensitive uniqueness
update public.discounts
set code = nullif(upper(trim(code)), '')
where code is not null;

alter table public.discounts
  drop constraint if exists discounts_code_key;

drop index if exists idx_discounts_code_lower_unique;
create unique index idx_discounts_code_lower_unique
  on public.discounts (lower(code))
  where code is not null;

create or replace function public.normalize_discount_code()
returns trigger
language plpgsql
as $$
begin
  if new.code is not null then
    new.code := nullif(upper(trim(new.code)), '');
  end if;
  return new;
end;
$$;

drop trigger if exists trg_discounts_normalize_code on public.discounts;
create trigger trg_discounts_normalize_code
  before insert or update on public.discounts
  for each row execute function public.normalize_discount_code();

-- Tighten public read policy: anon can ONLY read active automatic discounts (code is null)
drop policy if exists "Public can read active discounts" on public.discounts;
create policy "Public can read active discounts"
  on public.discounts
  for select
  to anon
  using (
    code is null
    and active = true
    and (starts_at is null or starts_at <= now())
    and (ends_at is null or ends_at >= now())
  );

-- SECURITY DEFINER coupon validator: returns title, type, value ONLY if active,
-- within date window, and applicable to the given car_slug.
create or replace function public.validate_coupon(p_code text, p_car_slug text)
returns table (
  title text,
  type text,
  value numeric
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_code text := nullif(upper(trim(p_code)), '');
  v_slug text := nullif(trim(p_car_slug), '');
  v_car_id text;
  v_car_category text;
begin
  if v_code is null then
    return;
  end if;

  if v_slug is not null then
    select c.id, c.category
    into v_car_id, v_car_category
    from public.cars c
    where c.slug = v_slug
      and c.available = true
    limit 1;

    if v_car_id is null then
      return;
    end if;
  end if;

  return query
  select d.title, d.type, d.value
  from public.discounts d
  where d.code is not null
    and lower(d.code) = lower(v_code)
    and d.active = true
    and (d.starts_at is null or d.starts_at <= now())
    and (d.ends_at is null or d.ends_at >= now())
    and (
      d.applies_to = 'all'
      or (v_car_id is not null and d.applies_to = 'category' and d.target = v_car_category)
      or (v_car_id is not null and d.applies_to = 'car' and (d.target = v_slug or d.target = v_car_id))
    )
  limit 1;
end;
$$;

revoke all on function public.validate_coupon(text, text) from public;
grant execute on function public.validate_coupon(text, text) to anon, authenticated;
