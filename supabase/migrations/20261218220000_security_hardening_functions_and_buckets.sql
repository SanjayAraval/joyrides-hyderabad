-- Migration: Security Hardening (function search_path + car-photos bucket limits)
-- No policies are loosened.

alter function public.set_updated_at() set search_path = public;
alter function public.is_admin() set search_path = public;
alter function public.normalize_discount_code() set search_path = public;

update storage.buckets
set
  file_size_limit = 5242880,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
where id = 'car-photos';
