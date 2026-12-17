-- HOMEX Admin Portal hardening + Realtime setup.
-- Review and run in Supabase SQL Editor after schema.sql.

create index if not exists inquiries_created_at_idx on public.inquiries (created_at desc);
create index if not exists inquiries_status_created_at_idx on public.inquiries (status, created_at desc);
create index if not exists inquiries_property_id_idx on public.inquiries (property_id);
create index if not exists properties_status_idx on public.properties (status);

-- Keep public inquiry submission available, but ensure visitors cannot read inquiries.
-- Existing admin-only SELECT/UPDATE policies from schema.sql remain in place.
alter table public.inquiries enable row level security;
alter table public.properties enable row level security;
alter table public.admin_users enable row level security;

-- Add tables to Supabase Realtime publication (safe to re-run).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'inquiries'
  ) then
    alter publication supabase_realtime add table public.inquiries;
  end if;
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'properties'
  ) then
    alter publication supabase_realtime add table public.properties;
  end if;
end $$;

-- Optional property image upload bucket. Create as public so the website can display
-- public image URLs; uploads/deletes remain restricted to authorized admins.
insert into storage.buckets (id, name, public)
values ('property-photos', 'property-photos', true)
on conflict (id) do update set public = true;

drop policy if exists "Admins upload HOMEX property photos" on storage.objects;
create policy "Admins upload HOMEX property photos" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'property-photos'
  and exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

drop policy if exists "Admins update HOMEX property photos" on storage.objects;
create policy "Admins update HOMEX property photos" on storage.objects
for update to authenticated
using (
  bucket_id = 'property-photos'
  and exists (select 1 from public.admin_users a where a.user_id = auth.uid())
)
with check (
  bucket_id = 'property-photos'
  and exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

drop policy if exists "Admins delete HOMEX property photos" on storage.objects;
create policy "Admins delete HOMEX property photos" on storage.objects
for delete to authenticated
using (
  bucket_id = 'property-photos'
  and exists (select 1 from public.admin_users a where a.user_id = auth.uid())
);

-- Public read access to property photos is required by the public listings website.
drop policy if exists "Public read HOMEX property photos" on storage.objects;
create policy "Public read HOMEX property photos" on storage.objects
for select to anon, authenticated
using (bucket_id = 'property-photos');

-- Do not add a service-role key to frontend code. Keep admin membership management
-- restricted to trusted project owners via SQL Editor/dashboard.
