-- Run this in Supabase SQL Editor. Enable email/password auth in Supabase Auth.
create extension if not exists pgcrypto;
create table if not exists public.properties (
 id uuid primary key default gen_random_uuid(),
 name text not null, location text not null, price numeric not null default 0,
 beds integer default 0, baths integer default 0, floor_area numeric default 0,
 lot_area numeric default 0, type text not null default 'House & Lot',
 status text not null default 'Available' check(status in ('Available','Reserved','Sold')),
 image text, image_label text, section text, notes text, homex_exclusive boolean not null default false, floor_area_options jsonb not null default '[]'::jsonb, description text, payment text, created_at timestamptz default now()
);
create table if not exists public.inquiries (
 id uuid primary key default gen_random_uuid(),
 full_name text not null, email text not null, mobile text not null,
 property_id uuid references public.properties(id) on delete set null,
 preferred_location text, budget text, contact_method text, message text,
 status text not null default 'New' check(status in ('New','Contacted','Follow-up','Closed')),
 created_at timestamptz default now()
);
create table if not exists public.admin_users (
 user_id uuid primary key references auth.users(id) on delete cascade,
 created_at timestamptz default now()
);
alter table public.properties add column if not exists image_label text;
alter table public.properties add column if not exists section text;
alter table public.properties add column if not exists notes text;
alter table public.properties add column if not exists homex_exclusive boolean not null default false;
alter table public.properties add column if not exists floor_area_options jsonb not null default '[]'::jsonb;
alter table public.properties enable row level security;
alter table public.inquiries enable row level security;
alter table public.admin_users enable row level security;
-- Public visitors may read property listings.
create policy "Public can read properties" on public.properties for select using (true);
-- Only registered admin users can manage properties.
create policy "Admins manage properties" on public.properties for all to authenticated
 using (exists(select 1 from public.admin_users a where a.user_id=auth.uid()))
 with check (exists(select 1 from public.admin_users a where a.user_id=auth.uid()));
-- Public inquiry insertion is allowed; inquiry reads/updates are admin-only.
create policy "Visitors submit inquiries" on public.inquiries for insert to anon, authenticated with check (true);
create policy "Admins read inquiries" on public.inquiries for select to authenticated
 using (exists(select 1 from public.admin_users a where a.user_id=auth.uid()));
create policy "Admins update inquiries" on public.inquiries for update to authenticated
 using (exists(select 1 from public.admin_users a where a.user_id=auth.uid()))
 with check (exists(select 1 from public.admin_users a where a.user_id=auth.uid()));
create policy "Admins read admin roster" on public.admin_users for select to authenticated
 using (user_id=auth.uid());
-- After creating your admin user in Authentication > Users, add their UUID:
-- insert into public.admin_users(user_id) values ('YOUR-AUTH-USER-UUID');
-- For multiple property photos, create a private/public Storage bucket named property-photos,
-- then add storage policies restricted to authenticated admin users. This starter currently
-- stores a primary image URL per property; add a gallery table/bucket policy for production.
