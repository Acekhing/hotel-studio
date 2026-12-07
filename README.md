# Hotel Stock & Cash Control (Phase 1 MVP)

Mobile-first app for a Ghanaian hotel: stock in, store to bar/kitchen transfers, end-of-shift
cash vs stock reconciliation, and an owner dashboard. Phone OTP login (Hubtel SMS), no public sign-up.
Full spec: [docs/spec.md](docs/spec.md).

Stack: Next.js 16 (App Router) · Tailwind + shadcn/ui · Supabase (Postgres, Auth, Storage) · Hubtel SMS · Vercel.

## Go-live checklist (one-time)

1. **Env vars.** `cp .env.example .env.local` and fill in:
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API)
   - `HUBTEL_CLIENT_ID`, `HUBTEL_CLIENT_SECRET`, `HUBTEL_SENDER_ID` (approved Sender ID, 11 chars max),
     `HUBTEL_ACCOUNT_TYPE` = `business` (sms.hubtel.com) or `personal` (smsc.hubtel.com, 5 requests/min)
2. **Push the database.**
   ```bash
   npx supabase login
   npx supabase link --project-ref yrmnqnbexcctryhcyyud
   npx supabase db push --include-seed
   ```
3. **Supabase Auth settings** (Dashboard → Authentication):
   - Sign In / Providers → **Phone: enabled**. Turn **"Allow new users to sign up" OFF** (this is what blocks
     self-registration; do not disable the phone provider itself or OTP login stops working).
   - Hooks → **Send SMS** → HTTPS → `https://<your-vercel-domain>/api/auth/send-sms`. Generate the secret and
     put it in `SUPABASE_SEND_SMS_HOOK_SECRET` (format `v1,whsec_...`).
4. **First user.**
   `node --env-file=.env.local scripts/bootstrap-sysadmin.mjs "+233XXXXXXXXX" "Your Name"`,
   then sign in and add the owner under Team.
5. **Deploy.** Import the repo in Vercel, add the same env vars (server-only ones are never `NEXT_PUBLIC_`),
   deploy, then set the hook URL from step 3. Keep `DEMO_MODE` and `EMAIL_LOGIN_ENABLED` unset or `false`:
   demo mode lets anyone sign in as anyone.

## Develop

```bash
npm run dev         # http://localhost:3000
npm test            # unit tests (calculations, phone, roles, SMS hook)
npm run typecheck && npm run lint
npm run db:test     # migrations + role/RLS/flow tests against a throwaway local Postgres
```

`db:test` needs a disposable Postgres (default `PGHOST=/tmp/hs_pg PGPORT=54999 PGUSER=postgres`);
it never touches Supabase.

## How the controls work

- **Roles:** `SYSADMIN → ADMIN → MANAGER → STAFF`, each can only create the roles below it (enforced in Postgres).
- **No silent edits:** purchases, transfers, adjustments, audit log are append-only (DB triggers). Closed shifts
  are locked. Corrections go through `adjust_stock` with a mandatory reason.
- **Atomic stock:** every change runs in a Postgres function (`record_purchase`, `transfer_stock`, `close_shift`, ...)
  with a role check and an audit row. Clients have no direct write access.
- **Staff never see cost prices** (they read the `staff_items` view) and do a **blind closing count**: expected
  stock is hidden until they submit.
- **One open shift at a time** (single bar). Bar stock cannot be adjusted while a shift is open.
- **Limitation:** quantities are in one unit per item. If the bar buys by the crate and sells by the bottle, add a
  `conversion_factor` after the onsite visit.
