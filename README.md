# oneSEVEN Platform

One multi-tenant platform for all 17 oneSEVEN apps. This first release contains:

- **Core:** sign-up and sign-in, organisations, team members and roles (Owner, Admin, Manager, Agent, Viewer), app subscriptions, an audit log, and the "All apps" catalogue.
- **oneSEVEN Capital:** loan DSA workflow, with leads, a pipeline board, a document checklist for each loan type, stage changes (New → Contacted → Docs pending → Logged in → Sanctioned → Disbursed / Rejected), notes and calls, lenders, sub-DSA partners, and monthly commission payouts.

The other 16 apps appear in the catalogue as "Coming in wave N" and will be added on this same core.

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
- Add email invites and password reset (needs an email provider), plus OTP or two-factor sign-in.
- Add rate limiting on login, file uploads for lead documents (S3-compatible storage), and an external VAPT.
