# HOMEX BUILDERS CORPORATION — Website + Admin Portal

Responsive static HTML/CSS/Vanilla JavaScript website backed by one shared Supabase project. The public website remains at `index.html`; the separate administrator portal is `admin.html`.

## Project files

- `index.html`, `styles.css`, `app.js`, `listings.js` — public HOMEX website and property inquiry form.
- `admin.html`, `admin.css`, `admin.js` — separate administrator login and CRM-style portal.
- `supabase-config.js` — shared Supabase URL and public anon/publishable key used by both systems.
- `supabase/schema.sql` — base tables and row-level security policies.
- `supabase/import-listings.sql` — supplied HOMEX listing import (50 property/project records and floor-area/payment alternatives).
- `supabase/admin-portal-migration.sql` — Realtime publication, indexes, and optional property image Storage bucket/policies.

## Supabase setup

1. Open your existing Supabase project. Do not create a second project or database.
2. If the existing database is not yet initialized, run `supabase/schema.sql` once. Do not rerun the property import if those listings are already present, or you may create duplicate rows depending on your existing import process.
3. Run `supabase/admin-portal-migration.sql` in the SQL Editor. It enables Realtime for `inquiries` and `properties`, adds query indexes, and configures the `property-photos` bucket for public display with admin-only uploads/updates/deletes.
4. Open `supabase-config.js` and set:
   - `url`: your Supabase project URL.
   - `anonKey`: your Supabase anon/publishable key.
   Only the public anon/publishable key belongs here. Never use the service-role key.
5. In Supabase Authentication, enable Email sign-in and create an administrator account.
6. Copy the new Auth user's UUID. In SQL Editor run (replace the placeholder):

   ```sql
   insert into public.admin_users (user_id)
   values ('YOUR-AUTH-USER-UUID');
   ```

7. Open `/admin.html` and sign in using that account. Authenticated users not present in `admin_users` are signed out and denied access.
8. Confirm the `inquiries` table is included in the `supabase_realtime` publication (the migration checks/adds it). Test a public inquiry in another browser and confirm it appears in the admin inbox.

## Admin portal features

- Dedicated authenticated admin entry at `admin.html`.
- Dashboard counts derived from live `properties` and `inquiries` records.
- CRM-style inquiry inbox with search, status/date filters, message detail, mailto, call, SMS, copy contact actions, and status updates (`New`, `Contacted`, `Follow-up`, `Closed`).
- Supabase Realtime listeners for new/changed inquiries and property changes, with toast notifications for new inquiries.
- Property create/edit/delete and status updates; existing `floor_area_options` are preserved when editing. Image upload uses the `property-photos` Storage bucket configured by the migration.
- Client directory, analytics, inquiry trend charts, status/property breakdowns, and CSV export.
- Responsive sidebar, tablet and mobile layouts.

## Security and production notes

- `admin_users` is the authorization allow-list. Create/remove admin membership only through trusted Supabase dashboard/SQL access.
- Keep RLS enabled. Public visitors can read property listings and insert inquiries; they must not be granted inquiry SELECT access. Admin inquiry reads/updates and property management rely on the admin membership check in RLS.
- The browser uses only the Supabase anon/publishable key. Never expose a service-role key, Resend key, or other secret in frontend code.
- Email reply currently opens the administrator's default email application using `mailto:`. Automated email sending/notifications are not configured; implement those through a Supabase Edge Function and a provider secret stored as an Edge Function secret.
- Review contact details, public listing data, pricing/availability, privacy notice, spam protection, and storage policies before production launch.

## Deploy to Vercel

Deploy the `houseandlot` folder as a static site. The public site is `/` and the admin portal is `/admin.html`. Keep `supabase-config.js` configured with the public project URL and anon/publishable key. No server-side service-role key is required by these static pages.

## Imported HLP listings

The supplied listing data includes 50 project/lot listings and 366 standard-finish floor-area/payment alternatives. Preserve `floor_area_options` when editing existing records. Confirm all listing prices and availability with HOMEX before publishing.
