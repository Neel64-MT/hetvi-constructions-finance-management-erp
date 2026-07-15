# ERP Finance System — Complete Build Plan (Handoff Document)

> **Purpose of this file:** Single source of truth for the finance system in this repo.
> This repository (`FinERP`) implements the plan below. See `README.md` for how to run it.
> **Do NOT invent features from prior ERP knowledge.** Implement only what is written here.

---

## 1. Business Context

- Construction / field operations company across **~18 districts** and **~8000 villages**.
- Currently tracks money in Excel; operates ~**8–10 bank accounts**.
- Core need: enter and track **Bank**, **Cash**, and **Bills** (inward/outward), driven by **Masters**.
- Data entry supports manual forms and Excel import (match their existing column format when provided).
- Vendor/Contractor stays **independent of Site** (no Site FK on Vendor). One contractor may work on many
  sites; some aren't site-related (e.g. electrician). Filtering is done at report time, not by forced FK.

## 2. Menu Tree

```
Dashboard
Manage Bank
Manage Cash
Bill Management
  ├── Bill Inward
  └── Bill Outward
Masters
  ├── Bank
  ├── Income Category  └── Income Sub Category
  ├── Expense Category └── Expense Sub Category
  ├── Site
  ├── Employee         └── Employee Category
  ├── Vendor (Contractor) └── Vendor Category
  └── Item
Settings
```

## 3. System Start Flow

1. Create **Masters** first (Banks, Categories, Sites, Employees, Vendors, Items).
2. Daily work starts with **Bank** entries.
3. Then **Cash** register entries.
4. Then **Bill Management** with partial settlements until receivable/payable reaches zero.

## 4. Masters

- **Bank**: Name, Account Number, IFSC, Branch Address, Opening Balance. Autocomplete everywhere.
- **Income Category** / **Expense Category**: separate tables. Name, Status, optional Description.
- **Income Sub / Expense Sub**: separate tables, each **dependent on its parent category** (parent FK).
- **Site**: Name, District, Status, Notes. Independent.
- **Employee**: Name, Employee Category (FK), Phone, Status, Notes. Used for Payment By / Paid By / Receiver.
- **Employee Category**: e.g. Site Owner, Cash Handler.
- **Vendor (Contractor)**: Name, Vendor Category (FK), Phone, Status, Notes. **No site FK.**
- **Vendor Category**: required when adding vendors.
- **Item**: Name, Unit, Status, Notes (e.g. Cement).
- **Payment By / Paid By / Receiver (Lenar)** are uses of the Employee master, not separate people masters.

## 5. Manage Bank (Bank Register)

Fields: Date*, Particular/Title, Type (Credit/Debit)*, Amount*, Payment Mode (Cash / Online-Bank),
Bank (required if bank), CapEx/OpEx/Other (3 radios)*, Direction (Income/Expense radio switches category),
Category, Sub Category (dependent), Vendor, Site, Payment By, Paid By, Notes.
Credit = money in, Debit = money out. Manual add + list + filters + Excel import + bank-wise balances
(Opening ± credits/debits). No auto-create of masters on import — flag unknown names.

## 6. Manage Cash (Cash Register)

Same credit/debit idea as bank but **no bank selector**. Fields: Date*, Title, Type*, Amount*,
Income/Expense (switches category), Category, Sub Category, Site, Party/Vendor, Receiver (Lenar),
Payment From/By, CapEx/OpEx/Other, Notes. Running balance from a configurable opening cash balance (Settings).

## 7. Bill Management

Two menus: **Bill Inward** (we took a bill; pay the party; receive cash back, often with commission) and
**Bill Outward** (mirror; wording becomes **Payable**).

Header: Date, Bill Number, Reference (separate id), Party (Vendor), Site, Item, Purchase/Net Amount,
GST % / Amount, Total, Commission %, TDS %, Bill Kind (Purchase/Service).

**Calculation rules (mandatory):**
```
net = 100
GST always on FULL net (never after commission): 18% -> 18 ; Total to party = 118
Commission 4% of net -> 4  (reduces cash back)
TDS 2% of net -> 2         (reduces cash back; usually 0 for purchase, set for service)
Receivable/Payable = net - commission - TDS = 100 - 4 - 2 = 94
```

**Partial settlements:** one bill has multiple receipt/payment entries via **Add Cash / Add Payment**.
Each: Date, Title, Amount, Mode (Cash/Bank), Bank (if bank), Notes. Remaining decreases until zero.
Adding a settlement also posts a **linked Cash/Bank register entry** (tagged `source: bill`) for traceability;
removing a settlement reverses it. Status: Open / Partial / Closed.

## 8. Dashboard

KPIs: Total Bank Balance, Cash Balance, Open Bill Receivable, Open Bill Payable.
Charts: credit/debit monthly trend, expense by category, bank-wise balance, activity by district
(the reference "map" card is replaced with a real district summary — no fake map content).

## 9. UI / UX

Soft UI / light glass cards, light grey canvas, white rounded cards, dark sidebar, vibrant chart accents
(red/orange/yellow/lime). Searchable autocomplete for all master selects. Searchable/paginated/sticky tables.
Reference image is **visual language only** — do not copy unrelated product concepts.

## 10. Data Model

`banks, income_categories, income_sub_categories, expense_categories, expense_sub_categories, sites,
employee_categories, employees, vendor_categories, vendors (no site_id), items, bank_entries, cash_entries,
bills (direction inward|outward), bill_settlements (linked cash/bank entry ids), users (placeholder auth)`.

## 12. Validation

Amounts > 0; Debit/Credit required; sub category must belong to selected category; bank required when mode = bank;
CapEx/OpEx/Other required; bill total = net + gst; settlement ≤ remaining; referenced masters can't be
hard-deleted (deactivate); vendor has no required site.

## 14. Out of Scope / TBD

Final multi-user roles (placeholder auth only), payroll, inventory stock ledger, statutory GST filing,
forcing Vendor↔Site FK (explicitly rejected).

## 16. Acceptance Criteria

1. All menus navigate to working pages. 2. Create masters, then post bank credit/debit with full classification.
3. Post cash credit/debit with dependent category dropdowns. 4. Inward bill → receivable → settle to zero.
5. Outward bill → payable → settle to zero. 6. GST on net; commission/TDS reduce due. 7. Vendor independent of site.
8. UI matches the reference language. 9. No invented features.

---

**This repo implements the above.** Data persists in browser `localStorage` via a single swappable data
layer (`src/data/store.ts`) so the whole system is clickable without a backend.
