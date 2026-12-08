# JARIN Fitness Studio · Employee Dashboard

Staff-only dashboard: members, enquiries (with chatbot transcripts), attendance, payroll with leave and
loss of pay, targets, expenses vs income, building loan, equipment, hiring (jobs, applicants and a talent
database), website content, gym photos and logo animations, team logins, and Excel backup and restore.
Roles: Owner/Admin, Manager, Trainer, Receptionist.

## How everything is connected

| Piece | Where | Notes |
|---|---|---|
| Website code | GitHub `rinu93/jarin-website` (branch `main`) | Public site, Ask JARIN chat, Member portal at `/member` |
| Dashboard code | GitHub `rinu93/jarin-dashboard` (branch `main`) | Employee Dashboard for Owner, Manager, Trainer, Receptionist |
| Hosting | Vercel projects `jarin-website` and `jarin-dashboard` | Every push to `main` builds and goes live automatically |
| Live addresses | https://jarin-website.vercel.app and https://jarin-dashboard.vercel.app | |
| Database and logins | Supabase project **JARIN GYM WEBSITE** (`yuvcjkdinbmjwfjwbxeb`) | Both sites use the same database and the same sign-in accounts |
| Owner sign-in | The owner's Gmail account, role **Owner** in Supabase | Managers and staff are invited from Team & logins |

Flow: edit code → push to GitHub `main` → Vercel builds → site live → the site reads and writes Supabase.
Shared files (`content.js`, `photos.js`, `loader.js`, `logomotion.js`, `brand.js`) and `public/photos/` are kept
identical in both repositories.

## 1. Database (Supabase)
`database.sql` is the complete, current database in one file, and it is already applied to the Supabase
project **JARIN GYM WEBSITE** (`yuvcjkdinbmjwfjwbxeb`). For a brand-new project, paste it into Supabase →
SQL Editor and run it (safe to run again).

In Supabase → Authentication → URL Configuration:
- **Site URL**: your dashboard URL, e.g. `https://jarin-dashboard.vercel.app`
- **Redirect URLs**: add `https://jarin-dashboard.vercel.app/**` and `https://jarin-website.vercel.app/**`

Invitation and password emails use Supabase's built-in sender (a few per hour). For regular use, add your
own SMTP under Authentication → Emails → SMTP Settings.

## 2. Deploy on Vercel
Import this repository (preset **Vite**) with:

| Name | Value |
|---|---|
| `VITE_SUPABASE_URL` | `https://yuvcjkdinbmjwfjwbxeb.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the project's anon key |

Set the website address in `config.js` (`WEBSITE_URL`).

## 3. First login
The **first account created becomes the Owner**. Sign up on the dashboard with the owner's email first,
then invite staff from **Team & logins**. An owner who accepts another invitation keeps the Owner role.

## 4. Backup and restore
- **Backup & restore → Download backup** saves every table to one Excel file (README sheet, one sheet per table, hidden `_meta`).
- **Restore**: drop a backup file, check the preview counts, confirm. Rows that already exist are skipped, never overwritten,
  and member / employee codes continue from the highest restored code. Restored members are credited to the Owner who restored them.

## Website content, offers, photos and logo (Owner and Manager)
- **Website content:** plans, fees, benefits, extra services, opening hours, hero facts and terms shown on the website.
  "Reset" goes back to the JARIN fee guide values.
- **Offers:** type (seasonal, students, special packages, referral rewards), badge, highlight, start and end dates, and
  price rows written as `Plan | old price | offer price`.
- **Photos & logo:** which gym photos play in the moving background (website, Member portal and dashboard), how
  often they change, and which logo animations open each page.

## IDs, owner profile and recovery
- IDs are automatic: members **JFS-M-0001**, employees **JFS-E-0001**, owner **JFS-O-0001** (prefixes in Gym settings).
- Employee records are for staff only. The owner has a separate owner profile, can't be linked to an employee
  record, and their access never ends.
- **Owner recovery PIN:** the owner sets it in Logins & Access. If the owner loses their password or email, a
  Manager opens **Owner recovery**, enters the PIN and either sends a reset link or sets a new owner email and
  password. 5 wrong tries lock it for 30 minutes; every attempt is shown to the owner. This uses the Supabase Edge
  Function `owner-recovery` (source in `supabase/functions/owner-recovery`).

## Welcome note and invoice
After registering a member, starting a website sign-up's first plan, or recording a renewal, the dashboard opens the
invoice (number like INV-2026-00001) with **Email**, **WhatsApp**, **Print / Save as PDF** and **Copy message**.
Members can also open their invoices in the Member portal.

## Local development
```bash
npm install
npm run dev
```
