# HOMEX BUILDERS CORPORATION — House & Lot Real Estate Website

A responsive HTML/CSS/JavaScript starter with a Supabase-backed property catalogue, inquiry capture, and protected admin dashboard.

## Run locally
Open `index.html` in a local development server (for example VS Code Live Server). The public site works in demo mode without Supabase; demo inquiries are saved only in that browser's localStorage and are **not** sent to an administrator.

## Connect Supabase
1. Create a Supabase project.
2. In SQL Editor, run `supabase/schema.sql`.
3. Then run `supabase/import-listings.sql` to import the 50 listings extracted from your HLP spreadsheet (including all 366 floor-area/payment options).
4. In `app.js` and `admin.js`, set `SUPABASE_URL` and `SUPABASE_ANON_KEY` to the project URL and public anon key. Never use a service-role key in browser code.
5. Enable Email provider in Authentication.
6. Create an admin account in Authentication > Users.
7. Copy that user's UUID and run the final `insert into public.admin_users...` statement in the SQL file.
8. Sign in at `admin.html`.

## Deploy to Vercel
Import this folder/repository into Vercel. It is a static site; `index.html` is the root entry point. Add your own domain and update the contact information and Messenger URL in `app.js` / `index.html`.

## Before publishing
- Replace HOMEX BUILDERS CORPORATION branding, sample properties, sample testimonial, phone, email, address, hours, Messenger link, and map embed with verified business information.
- Replace demo images with property photos you own or are licensed to use.
- Set up email notifications through a Supabase Edge Function + trusted email provider (for example Resend). Do not put email-provider secrets in frontend code.
- Configure Supabase Storage for multi-photo galleries and add a gallery table if needed.
- Add CAPTCHA/Turnstile or equivalent server-side anti-spam verification, rate limiting, consent/privacy policy, and production monitoring.
- Review RLS policies and test with anon and admin accounts before launch.

## Current implementation notes
- Public listing search, location/type/bedroom/price/status filters, detail modal, inquiry validation, and mobile navigation are implemented.
- Inquiry submissions go to Supabase when configured; otherwise they are stored locally as a clearly labelled demo.
- Admin authentication, property CRUD, inquiry status updates, search, and CSV export require Supabase configuration.
- The inquiry email notification, multiple uploaded image gallery, map embed, floor plans, and real testimonials need business/provider details and production configuration; they are not represented as already working.


## Imported HLP listings
The workbook includes 50 lot/project listings and 366 standard-finish floor-area/payment alternatives. The site displays a starting TCP per listing, marks the 18 yellow-shaded HOMEX EXCLUSIVE entries, marks the SOLD-stamped listing as Sold, and shows a full comparison table in the property detail view. 21 images were embedded in the workbook; 20 are property/site photos and one is a SOLD stamp. The site includes the 20 usable source photos, reuses photos within their matching project/section, and uses clearly labelled illustrative imagery for listings without an embedded photo. The workbook's 8.5% interest-rate disclaimer is shown in the property detail view. Confirm availability and pricing with Homex before publishing.
