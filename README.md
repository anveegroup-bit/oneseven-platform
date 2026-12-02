# oneSEVEN Platform

One multi-tenant platform for all 17 oneSEVEN apps. This first release contains:

- **Core:** sign-up and sign-in, organisations, team members and roles (Owner, Admin, Manager, Agent, Viewer), app subscriptions, an audit log, and the "All apps" catalogue.
- **Sign-in options:** password, a 6-digit code sent by email, and "forgot password" reset links. Failed sign-ins are rate limited.
- **Team:** invite people by email (the link works for 7 days), resend or revoke invites, change roles, and change your own name and password.
- **oneSEVEN Capital:** loan DSA workflow, with leads, a pipeline board, a document checklist for each loan type, stage changes (New → Contacted → Docs pending → Logged in → Sanctioned → Disbursed / Rejected), file uploads for each checklist document (PDF, JPG, PNG or WebP, up to 10 MB, type checked from the file contents), notes and calls, lenders, sub-DSA partners, and monthly commission payouts.

- **oneSEVEN Billing:** customers, items with HSN/SAC and GST rates, quotations and GST invoices (CGST + SGST or IGST from the place of supply, amounts in words, numbering per financial year such as INV/2026-27/0001), printable invoices, quote-to-invoice conversion, recording payments, emailing invoices and reminders, and a dashboard with money owed by age and GST by rate.
- **oneSEVEN Payments:** a payment page for every invoice with a UPI QR code and bank details, payment requests without an invoice, customers reporting their UTR, staff confirming payments against the bank statement, and a collections dashboard.

The other 14 apps appear in the catalogue as "Coming in wave N" and will be added on this same core.

## Stack

Next.js 15 (App Router, Server Actions), TypeScript, Tailwind CSS 4, PostgreSQL with the Prisma ORM, and cookie sessions (bcrypt-hashed passwords, SHA-256-hashed session tokens).

## Run it locally

Requires Node 20+ and PostgreSQL 14+.

```bash
cp .env.example .env          # set DATABASE_URL
npm install
npm run db:migrate            # create tables
npm run db:seed               # optional demo data
npm run dev                   # http://localhost:3000
```

Demo login after seeding: `demo@oneseven.local` / `demo12345`. The demo also has a manager (`priya@oneseven.local`) and an agent (`rahul@oneseven.local`), each with the same password.

## Settings (`.env`)

| Variable | What it does |
| --- | --- |
| `DATABASE_URL` | PostgreSQL connection |
| `APP_URL` | Public address used in email links, e.g. `https://app.oneseventech.in` |
| `SMTP_URL` | SMTP server for real email, e.g. `smtps://user:pass@smtp.example.com:465`. If empty, emails are not sent: they are printed to the server log and saved in the `OutboundEmail` table, which is handy in development |
| `MAIL_FROM` | Sender name and address |
| `UPLOAD_DIR` | Folder for uploaded documents (default `./uploads`) |

## Tests

With the app running on port 3000, no `SMTP_URL`, and the demo data seeded (`npm run db:seed`):

```bash
npm run test:e2e
```

This drives a real browser through 82 checks: Capital leads and payouts, uploads, invites, password reset, email codes, rate limits, and Billing and Payments (GST maths, numbering, payment links, UTR reporting and confirmation, permissions, phone layouts).

`npm run test:unit` checks the GST and money calculations: tax splits, rounding, financial years, amounts in words, GSTIN check digits and UPI links.

## Project layout

```
prisma/schema.prisma        data model (core + Capital)
prisma/seed.ts              demo data
src/lib/auth.ts             sessions, requireSession(), roles, audit()
src/lib/apps.ts             the 17-app catalogue
src/lib/capital.ts          loan types, document lists, stage rules, payout maths
src/app/(auth)/             login and sign-up
src/app/(app)/              signed-in shell (sidebar)
src/app/(app)/capital/      Capital pages and server actions
src/app/(app)/settings/     team and activity log
```

## Rules every module follows

- Every query is scoped by `organizationId` from `requireSession()`. Never trust an ID from the browser without checking it belongs to the organisation.
- Every write checks the user's role and is recorded with `audit()`.
- Forms submit to server actions that return `{ error }` or `{ ok }`. Use `ActionForm` / `useFormAction` so a validation error doesn't clear what the user typed.

## Production checklist (not done yet)

- Host in an Indian region (for example AWS ap-south-1), using managed Postgres with daily backups.
- Set `SMTP_URL` to a transactional email provider (for example Amazon SES Mumbai, Zoho ZeptoMail or SendGrid).
- Move document storage to S3-compatible storage with encryption (replace `src/lib/storage.ts`; keys already look like S3 object keys), and back it up.
- Move the in-memory rate limiter (`src/lib/rate-limit.ts`) to Redis if you run more than one server.
- SMS codes need a DLT-registered SMS provider; email codes work today.
- An external VAPT before customer data goes in.
