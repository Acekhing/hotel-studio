# Project Specification: Hotel Stock & Cash Control (Phase 1 MVP)

> **Context for AI Coding Agents (Cursor / Claude Code):**
> This document outlines the product context, operational reality, user constraints, and technical scope for a lightweight hospitality inventory and shift-reconciliation web application built for the **Ghanaian hospitality market**. Prioritize **speed, mobile-first usability, strict data accountability, and zero-bloat workflows** over complex enterprise accounting features.

---

## 1. Discovery Call Summary & Operational Context
* **Stakeholder:** Mr. Homiah (Independent Hotel Owner, Ghana)
* **Date:** December 6, 2026
* **Objective:** Identify genuine operational bottlenecks in an independent hotel before writing code.

### Key Findings from the Field
1. **What Works (Do Not Build):**
   * **Room Occupancy & Revenue Protection:** The hotel uses a smart swipe-card power system linked to a central computer. Rooms have no electricity without an active keycard, preventing staff from renting out rooms off the books.
   * **Housekeeping:** Routine cleaning runs smoothly without software intervention.
2. **Core Pain Point #1 — F&B Inventory, Kitchen Usage & Cash Reconciliation (Immediate MVP Focus):**
   * The hotel lacks a formal accounting setup or dedicated accountant.
   * There is zero real-time visibility into food and beverage (F&B) purchases, what the kitchen/bar consumes daily, and whether the money staff bring in matches the stock that left the shelves.
   * The owner needs a fast way to check current stock from his phone, get low-stock alerts, and spot cash/stock discrepancies immediately.
3. **Core Pain Point #2 — Staff Discipline & High Turnover (Future Phase / Adjacent Opportunity):**
   * High staff turnover, lack of basic hospitality training, and low discipline (staff cutting corners or idling on phones).
   * **Crucial Design Constraint:** *"Software only works with the right person running it. People who cut corners make it fail."* Therefore, the system **cannot rely on passive honesty**. It must enforce accountability through opening/closing stock counts, manager/owner sign-offs, and automatic variance calculations.

---

## 2. The Core Problem Statement
Independent hotels lose significant margin in their **Store, Bar, and Kitchen** due to disconnected manual tracking (notebooks, loose receipts, or verbal handovers):
1. **Blind Purchasing:** Stock is bought without a centralized digital log of unit costs and quantities.
2. **Unaccounted Consumption:** Items move from the main store to the kitchen or bar without clear tracking of expected yield or sales value.
3. **Shift Leakage (Cash vs. Stock Variance):** At the end of a shift, staff report cash/MoMo collected, but there is no instant check comparing `(Opening Stock + Stock Added - Closing Stock) \times Selling Price` against `Actual Money Collected`.
4. **Delayed Owner Visibility:** Because there is no accountant, discrepancies are either never caught or discovered weeks too late.

---

## 3. Product Philosophy & Guardrails (For the Engineer / AI)
* **Mobile-First & Low-Friction:** Staff and managers will use smartphones or a front-desk tablet. Forms must require minimal typing (dropdowns, numeric steppers, and quick-entry tables).
* **Auditability Over Editability:** Once a shift log or stock issue is submitted, staff **cannot** silently edit or delete historical entries. Corrections require an Owner/Manager adjustment log with a mandatory reason.
* **No Public Sign-Ups:** Nobody can self-register. Only pre-provisioned active phone numbers (`+233...`) can request an OTP to log in.
* **No Complex Double-Entry Accounting (Yet):** Do not build general ledgers, tax filing, or payroll. Focus strictly on **Stock Movement + Expected Cash vs. Actual Cash**.
* **Placeholder-Ready Catalog:** The exact store/bar SKU list will be populated after an upcoming onsite workflow audit. Seed the database with realistic sample Ghanaian hotel F&B items (e.g., bottled water, minerals/soft drinks, Club/Star beer, spirits, rice, cooking oil, chicken) so the app is immediately testable.

---

## 4. User Roles, Permissions & Provisioning Hierarchy

### Strict Account Creation Chain
Public registration is **completely disabled**. Users must be added by an authorized higher role before they can log in via Phone OTP:
1. **`SYSADMIN` $\rightarrow$ creates/adds `ADMIN`** (e.g., onboarding Mr. Homiah and any co-owners).
2. **`ADMIN` $\rightarrow$ creates/adds `MANAGER` or `STAFF`**
3. **`MANAGER` $\rightarrow$ creates/adds `STAFF`** (cannot create `ADMIN` or other `MANAGER` accounts).

### Role Definitions
1. **System Administrator (`SYSADMIN` - Developer / Platform Superuser):**
   * Top-level system access for onboarding, provisioning, and technical support.
   * Creates and manages **Owner (`ADMIN`)** accounts (and can manage any lower role if needed).
   * Inspects audit logs and system health across the deployment.
2. **Owner (`ADMIN` - Mr. Homiah):**
   * Full operational visibility across all locations (Main Store, Bar, Kitchen).
   * Views Executive Dashboard (stock value, low-stock alerts, daily cash variances).
   * Approves/audits adjustments, sets item costs/selling prices, and creates/deactivates `MANAGER` and `STAFF` users.
3. **Storekeeper / Manager (`MANAGER`):**
   * Logs **Stock-In (Purchases)** from suppliers.
   * Logs **Stock-Out (Issues)** from Main Store to Bar or Kitchen.
   * Reviews and signs off on end-of-shift reconciliations.
   * Creates and deactivates `STAFF` users only.
4. **Bar / Front-Desk Attendant (`STAFF`):**
   * Views assigned shift items only (no access to cost prices, profit margins, or owner dashboards).
   * Submits **End-of-Shift Closing Count** and **Cash / Mobile Money (MoMo) Collected**.

---

## 5. Authentication Architecture (Phone OTP + Hubtel SMS)

Because Ghanaian hotel staff do not reliably use email or Google accounts, **all authentication uses Ghanaian Phone Numbers (`+233` format) + 6-Digit SMS OTP via Hubtel**.

### Recommended Integration Pattern: Supabase Custom SMS Hook + Hubtel OTP
1. **Disable Public Signups in Supabase Auth:**
   * Turn off `Enable Email Signup` and `Enable Phone Signup` for uninvited users, or enforce `shouldCreateUser: false` on `supabase.auth.signInWithOtp({ phone })`.
2. **Pre-Provisioning Flow (`createUser` Server Action):**
   * When an authorized user (`SYSADMIN`, `ADMIN`, or `MANAGER`) adds a new team member in `/admin/users`:
     * Server validates caller's role against the hierarchy (`SYSADMIN -> ADMIN`, `ADMIN -> MANAGER|STAFF`, `MANAGER -> STAFF`).
     * Normalizes phone number to E.164 format (`024XXXXXXX` $\rightarrow$ `+23324XXXXXXX`).
     * Calls `supabase.auth.admin.createUser({ phone, phone_confirm: true })` using `SUPABASE_SERVICE_ROLE_KEY`.
     * Inserts the corresponding profile record into `public.users` with `role`, `is_active = true`, and `created_by`.
3. **Login Flow (`/login`):**
   * User enters their Ghanaian phone number (`024...`, `054...`, `055...`, `020...`, `027...`).
   * Server checks `public.users` to confirm the phone exists and `is_active = true`. (If not found or deactivated, reject immediately before sending an SMS to save Hubtel credits).
   * Calls `supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })`.
   * **Supabase Send SMS Hook** (Edge Function or Next.js API webhook `/api/auth/send-sms`) intercepts the OTP generated by Supabase and dispatches it via the **Hubtel SMS API** (`https://smsc.hubtel.com/v1/messages/send` or Hubtel OTP endpoint).
   * User enters the 6-digit SMS code $\rightarrow$ `supabase.auth.verifyOtp({ phone, token, type: 'sms' })` $\rightarrow$ redirected to role-appropriate home screen (`/dashboard` for `ADMIN`/`SYSADMIN`, `/inventory` for `MANAGER`, `/shifts` for `STAFF`).

---

## 6. Phase 1 MVP Functional Scope ("Stock & Cash Control")

### Module 1: Item & Stock Catalog
* **Fields:** `id`, `name`, `category` (`BAR_DRINK`, `KITCHEN_RAW`, `GENERAL`), `unit` (e.g., `bottle`, `crate`, `kg`, `bag`, `pack`), `cost_price`, `selling_price` (nullable for raw kitchen ingredients), `reorder_level`, `store_qty`, `bar_qty`.
* **Behavior:** Supports both **Retail/Bar items** (have a direct `selling_price` for cash reconciliation) and **Kitchen Raw Materials** (tracked by `cost_price` and usage volume).

### Module 2: Stock-In (Purchases Log)
* Record new stock arriving at the hotel.
* **Fields:** `item_id`, `quantity`, `unit_cost`, `total_cost`, `supplier` (optional), `receipt_url` (optional Supabase Storage upload), `recorded_by`, `created_at`.
* **Behavior:** Automatically increments `store_qty` and updates average/latest `cost_price`.

### Module 3: Internal Stock Transfer (Store $\rightarrow$ Bar / Kitchen)
* Track items leaving the main store for daily operations.
* **Fields:** `item_id`, `destination` (`BAR` or `KITCHEN`), `quantity`, `unit_cost_snapshot`, `issued_by`, `received_by_name`, `created_at`.
* **Behavior:**
  * Deducts from `store_qty`.
  * If `destination == BAR`, increments `bar_qty`.
  * If `destination == KITCHEN`, logs directly as daily kitchen consumption cost (`quantity * cost_price`).

### Module 4: Shift Reconciliation (The Anti-Leakage Engine)
* Run at the end of every Bar/POS shift.
* **Workflow:**
  1. System auto-populates **Opening Stock** (from previous shift's Closing Stock) + **Stock Received from Store** during the shift = **Total Available Stock**.
  2. Attendant enters **Closing Physical Stock** for each item.
  3. System computes **Units Sold** = `Total Available Stock - Closing Physical Stock`.
  4. System computes **Expected Revenue** = $\sum (\text{Units Sold} \times \text{Selling Price})$.
  5. Attendant enters **Actual Cash Collected (GHS)** + **Actual MoMo / Card Collected (GHS)**.
  6. System calculates **Variance** = `(Actual Cash + Actual MoMo) - Expected Revenue`.
  7. Flags any negative variance (shortage) in red (`status = 'FLAGGED'`) for immediate Manager/Owner review.

### Module 5: Owner Quick-Check Dashboard
* Designed to be readable on a smartphone in under 30 seconds:
  * **Low-Stock Warnings:** List of items where `store_qty <= reorder_level`.
  * **Today's Kitchen Usage Cost (GHS):** Total cost of raw food/ingredients issued to the kitchen today vs. 7-day daily average.
  * **Daily Shift Variance Summary (GHS):** Expected sales vs. Actual money accounted for across shifts (highlights shortages immediately).
  * **Quick Stock Lookup:** Fast search bar to check exact quantities currently in Main Store and Bar.

### Module 6: Hierarchical User & Role Management (`/admin/users`)
* **Strict Role Enforcement (Server-Side + RLS):**
  * `SYSADMIN` can create, edit, and deactivate `ADMIN` (and lower roles if needed).
  * `ADMIN` can create, edit, and deactivate `MANAGER` and `STAFF` (cannot view/edit `SYSADMIN`).
  * `MANAGER` can create, edit, and deactivate `STAFF` only (cannot view/edit `ADMIN` or other `MANAGER` accounts).
* Deactivating a user (`is_active = false`) immediately blocks future OTP requests and revokes active access.

---

## 7. Database Schema (Supabase / PostgreSQL)

```sql
-- Users (linked 1:1 with Supabase auth.users via phone number)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  auth_user_id UUID UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT UNIQUE NOT NULL, -- Normalized E.164 format e.g. +233244123456
  role TEXT CHECK (role IN ('SYSADMIN', 'ADMIN', 'MANAGER', 'STAFF')) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Inventory Items (All monetary values in GHS)
CREATE TABLE items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  category TEXT CHECK (category IN ('BAR_DRINK', 'KITCHEN_RAW', 'GENERAL')) NOT NULL,
  unit TEXT NOT NULL, -- e.g., bottle, crate, kg, bag
  cost_price NUMERIC(10, 2) NOT NULL DEFAULT 0,
  selling_price NUMERIC(10, 2), -- NULL for raw kitchen ingredients
  reorder_level INTEGER NOT NULL DEFAULT 5,
  store_qty NUMERIC(10, 2) NOT NULL DEFAULT 0,
  bar_qty NUMERIC(10, 2) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Stock Purchases (Stock-In)
CREATE TABLE stock_purchases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID REFERENCES items(id) ON DELETE RESTRICT,
  quantity NUMERIC(10, 2) NOT NULL,
  unit_cost NUMERIC(10, 2) NOT NULL,
  total_cost NUMERIC(10, 2) NOT NULL,
  supplier TEXT,
  receipt_url TEXT,
  recorded_by UUID REFERENCES users(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Internal Transfers (Store -> Bar or Kitchen)
CREATE TABLE stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  item_id UUID REFERENCES items(id) ON DELETE RESTRICT,
  destination TEXT CHECK (destination IN ('BAR', 'KITCHEN')) NOT NULL,
  quantity NUMERIC(10, 2) NOT NULL,
  unit_cost_snapshot NUMERIC(10, 2) NOT NULL,
  issued_by UUID REFERENCES users(id),
  received_by_name TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Bar / POS Shifts
CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID REFERENCES users(id),
  status TEXT CHECK (status IN ('OPEN', 'CLOSED', 'FLAGGED')) NOT NULL DEFAULT 'OPEN',
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  expected_revenue NUMERIC(10, 2) DEFAULT 0,
  actual_cash NUMERIC(10, 2) DEFAULT 0,
  actual_momo_card NUMERIC(10, 2) DEFAULT 0,
  variance NUMERIC(10, 2) DEFAULT 0,
  notes TEXT
);

-- Shift Item Snapshots (Opening vs Closing Count per Item)
CREATE TABLE shift_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id UUID REFERENCES shifts(id) ON DELETE CASCADE,
  item_id UUID REFERENCES items(id) ON DELETE RESTRICT,
  opening_qty NUMERIC(10, 2) NOT NULL,
  added_qty NUMERIC(10, 2) NOT NULL DEFAULT 0,
  closing_qty NUMERIC(10, 2),
  sold_qty NUMERIC(10, 2),
  selling_price_snapshot NUMERIC(10, 2) NOT NULL,
  expected_amount NUMERIC(10, 2)
);
```

---

## 8. Locked Tech Stack & Deployment Architecture

* **Framework:** **Next.js (App Router)** with **TypeScript** (unified frontend + Server Actions/API routes in a single repo).
* **Styling & UI:** **Tailwind CSS** + **shadcn/ui** (mobile-first, large touch targets, high-contrast status badges for variances and low stock).
* **Database, Auth & Storage:** **Supabase**
  * **PostgreSQL:** Core relational database using the schema in Section 7.
  * **Supabase Phone Auth + Hubtel SMS Hook:** Passwordless 6-digit SMS OTP for `+233` numbers; zero self-signup (`shouldCreateUser: false`).
  * **Supabase Storage:** Bucket (`receipts`) for snapping photos of supplier purchase receipts on mobile.
* **SMS Gateway:** **Hubtel SMS API** (configured via Supabase Auth *Send SMS Hook* to deliver OTP codes reliably to MTN, Telecel, and AT numbers in Ghana).
* **Hosting & CI/CD:** **Vercel**
  * Connected directly to GitHub for instant preview URLs and zero-config production deploys—allowing live mobile links to be shared with Mr. Homiah immediately after every field iteration.

### Recommended Project Structure (For Cursor / Claude Code)
```text
├── src/
│   ├── app/
│   │   ├── (auth)/login/          # Ghanaian phone input (+233) & 6-digit OTP verification
│   │   ├── api/auth/send-sms/     # Supabase Send SMS Hook -> Hubtel SMS API dispatcher
│   │   ├── admin/users/           # Hierarchical provisioning (SysAdmin->Admin->Manager->Staff)
│   │   ├── dashboard/             # Owner Quick-Check Dashboard (KPIs, Alerts, Variances in GHS)
│   │   ├── inventory/             # Item catalog, Stock-In (Purchases), Stock-Out (Transfers)
│   │   ├── shifts/                # Active shift view & End-of-Shift Reconciliation flow
│   │   └── layout.tsx             # Mobile-first bottom nav / responsive shell
│   ├── components/
│   │   ├── ui/                    # shadcn/ui primitives
│   │   ├── shift-reconcile-form.tsx
│   │   └── stock-action-modal.tsx
│   ├── lib/
│   │   ├── supabase/              # Supabase client (browser + server + admin service role)
│   │   ├── hubtel.ts              # Hubtel SMS API client & +233 phone normalizer
│   │   ├── actions/               # Next.js Server Actions (user provisioning, stock & shift mutations)
│   │   └── calculations.ts        # Pure functions for variance & expected revenue math
│   └── types/
│       └── database.ts            # Generated Supabase TypeScript types
├── supabase/
│   ├── migrations/                # SQL schema from Section 7
│   └── seed.sql                   # Default SysAdmin (+233...), sample Ghanaian hotel F&B items & demo shift
└── mvp_spec.md                    # This specification file
```

### Environment Variables (`.env.local`)
```env
NEXT_PUBLIC_SUPABASE_URL=your_supabase_project_url
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_supabase_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# Supabase Send SMS Hook Secret
SUPABASE_SEND_SMS_HOOK_SECRET=your_webhook_secret

# Hubtel SMS Credentials
HUBTEL_CLIENT_ID=your_hubtel_client_id
HUBTEL_CLIENT_SECRET=your_hubtel_client_secret
HUBTEL_SENDER_ID=HotelCtrl
```

---

## 9. Pre-Launch Field Verification Checklist (Onsite Visit)
Before finalizing field names and unit conversions in v1, verify the following during the onsite hotel walkthrough:
- [ ] **Units of Measure:** Do they buy drinks in crates/packs and sell in single bottles/tots? (If yes, add a `conversion_factor` field, e.g., `1 crate = 24 bottles`).
- [ ] **Paper Trail:** Inspect existing store notebooks, supplier receipts, and bar tally sheets to mirror their familiar terminology.
- [ ] **Shift Structure:** Confirm how many shifts run per day (e.g., Morning/Evening or 24-hour handover) and who signs off on cash.
- [ ] **Connectivity:** Check MTN/Telecel data and Wi-Fi reliability in the store and bar areas.
- [ ] **Hubtel Sender ID:** Confirm your Hubtel Sender ID is approved and active for instant OTP delivery.