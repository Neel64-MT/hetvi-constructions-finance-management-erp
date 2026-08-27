# FinERP — ERP Finance System (v1)

A full, clickable React finance-management website implementing the handoff plan:
**Masters → Manage Bank → Manage Cash → Bill Management (Inward / Outward) → Dashboard.**

Built with **Vite + React + TypeScript**. Data persists in the browser (`localStorage`)
through a single swappable data layer, so the whole system works end-to-end with no backend.

## Getting started

```bash
npm install
npm run dev      # http://localhost:5173
```

Build for production:

```bash
npm run build && npm run preview
```

Sign in with an account created via signup or seeded in the API (`npm run prisma:seed` in `backend`).

## What's included

- **Dashboard** — KPIs (bank balance, cash balance, open receivable/payable) + charts
  (credit/debit trend, expense by category, bank-wise balance, activity by district).
- **Manage Bank** — bank register with credit/debit, payment mode, CapEx/OpEx/Other,
  income/expense category + dependent sub-category, vendor, site, payment-by / paid-by,
  filters, bank-wise live balances, and Excel import (with template + validation).
- **Manage Cash** — cash register (no bank selector) with running balance, receiver (Lenar),
  filters and Excel import.
- **Bill Inward / Outward** — bill header, GST **always on full net**, commission & TDS reduce
  the receivable/payable, and **partial settlements** (Add Cash/Payment) until remaining = 0.
  Each settlement posts a linked Cash/Bank register entry (tagged `source: bill`).
- **Masters** — Bank, Income Category + Sub, Expense Category + Sub, Site, Employee + Category,
  Vendor (Contractor, **no site FK**) + Category, Item. Full List / Add / Edit / Deactivate,
  duplicate guard, and delete-protection for referenced records.
- **Settings** — opening cash balance, company name, reset-to-sample / clear-all.

## Architecture

```
src/
  data/        store.ts (localStorage + pub/sub), seed.ts, hooks.ts
  lib/         calc.ts (bill math + balances), bills.ts (settlement engine),
               excel.ts, format.ts, refs.ts
  components/  Layout, DataTable, Modal, SearchSelect, ImportModal, Toast, ui.tsx
  pages/       Dashboard, Login, Settings, bank/, cash/, bills/, masters/
```

The data layer (`src/data/store.ts`) is the only place that touches persistence — replace it
with an API/Supabase without changing any page.

## Bill calculation (as specified)

```
net = 100
GST 18% on net       -> 18   total to party = 118
Commission 4% of net -> 4
TDS 2% of net        -> 2    (0 for normal purchase bills)
Receivable/Payable   = net - commission - TDS = 100 - 4 - 2 = 94
```

## Out of scope / TBD

Multi-user roles, payroll, inventory stock ledger, statutory GST filing — per the plan.
