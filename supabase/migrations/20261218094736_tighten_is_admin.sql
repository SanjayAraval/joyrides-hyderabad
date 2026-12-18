-- Tighten public.is_admin() so only authenticated users with
-- app_metadata.role = 'admin' qualify as admin.
-- No other policies are modified or loosened.

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') = 'admin', false);
$$;
