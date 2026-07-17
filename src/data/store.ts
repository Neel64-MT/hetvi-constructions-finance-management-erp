import type { Bill, Collections, CollectionName, Settings } from '../types'
import { seedDB } from './seed'
import { computeBill } from '../lib/calc'

// ============================================================================
// Tiny localStorage-backed data store with pub/sub for React (useSyncExternalStore).
// This is the single data-access layer — swap it for an API/Supabase later
// without touching the pages, which only talk to these functions/hooks.
// ============================================================================

const DB_KEY = 'finerp_db_v1'
const SETTINGS_KEY = 'finerp_settings_v1'

const DEFAULT_SETTINGS: Settings = {
  openingCashBalance: 0,
  companyName: 'FinERP',
}

let cache: Collections | null = null
let settingsCache: Settings | null = null
const listeners = new Set<() => void>()

/** Fill missing commission/TDS amounts on legacy bills so dashboards can use stored values. */
function migrateBills(bills: Bill[]): { bills: Bill[]; changed: boolean } {
  let changed = false
  const next = bills.map((b) => {
    const missingCommission = b.commissionAmount == null || Number.isNaN(b.commissionAmount)
    const missingTds = b.tdsAmount == null || Number.isNaN(b.tdsAmount)
    const missingGst = b.gstAmount == null || Number.isNaN(b.gstAmount)
    if (!missingCommission && !missingTds && !missingGst) return b
    const math = computeBill({
      netAmount: b.netAmount ?? 0,
      gstPercent: b.gstPercent ?? 0,
      commissionPercent: b.commissionPercent ?? 0,
      tdsPercent: b.tdsPercent ?? 0,
    })
    changed = true
    return {
      ...b,
      commissionPercent: b.commissionPercent ?? 0,
      commissionAmount: missingCommission ? math.commissionAmount : b.commissionAmount,
      tdsPercent: b.tdsPercent ?? 0,
      tdsAmount: missingTds ? math.tdsAmount : b.tdsAmount,
      gstPercent: b.gstPercent ?? 0,
      gstAmount: missingGst ? math.gstAmount : b.gstAmount,
      totalAmount: b.totalAmount ?? math.totalAmount,
    }
  })
  return { bills: next, changed }
}

/** Sample outward bills + settlements for demo / upgraded local DBs. */
const OUTWARD_SAMPLES = [
  {
    id: 'bill_out_001',
    billNumber: 'OUT-1001',
    date: () => new Date().toISOString().slice(0, 10),
    reference: 'REF-O1',
    vendorIdx: 0,
    siteIdx: 3,
    itemIdx: 1,
    netAmount: 250000,
    gstPercent: 18,
    commissionPercent: 2,
    tdsPercent: 0,
    billKind: 'purchase' as const,
    remainingAmount: 50000,
    status: 'partial' as const,
    notes: 'Steel supply — Latur camp (partially paid)',
    settlements: [
      { id: 'set_out_1', title: 'First payment — bank transfer', amount: 145000, mode: 'bank' as const, bankIdx: 0, time: '08:00:00' },
      { id: 'set_out_2', title: 'Second payment — cash', amount: 50000, mode: 'cash' as const, bankIdx: null, time: '10:00:00' },
    ],
  },
  {
    id: 'bill_out_002',
    billNumber: 'OUT-1002',
    date: () => '2026-02-15',
    reference: 'REF-O2',
    vendorIdx: 1,
    siteIdx: 2,
    itemIdx: 2,
    netAmount: 85000,
    gstPercent: 18,
    commissionPercent: 0,
    tdsPercent: 2,
    billKind: 'service' as const,
    remainingAmount: null,
    status: 'open' as const,
    notes: 'Electrical work — Jalna pipeline (open payable)',
    settlements: [],
  },
  {
    id: 'bill_out_003',
    billNumber: 'OUT-1003',
    date: () => '2026-01-20',
    reference: 'REF-O3',
    vendorIdx: 2,
    siteIdx: 0,
    itemIdx: 0,
    netAmount: 120000,
    gstPercent: 18,
    commissionPercent: 3,
    tdsPercent: 0,
    billKind: 'purchase' as const,
    remainingAmount: 0,
    status: 'closed' as const,
    notes: 'Cement purchase — Aurangabad (fully settled)',
    settlements: [
      { id: 'set_out_3', title: 'Full payment — bank transfer', amount: null, mode: 'bank' as const, bankIdx: 0, date: '2026-01-25', time: '11:00:00' },
    ],
  },
  {
    id: 'bill_out_004',
    billNumber: 'OUT-1004',
    date: () => '2026-03-10',
    reference: 'REF-O4',
    vendorIdx: 0,
    siteIdx: 1,
    itemIdx: 1,
    netAmount: 60000,
    gstPercent: 12,
    commissionPercent: 0,
    tdsPercent: 0,
    billKind: 'purchase' as const,
    remainingAmount: 25000,
    status: 'partial' as const,
    notes: 'Steel rods — Beed cluster (one payment made)',
    settlements: [
      { id: 'set_out_4', title: 'First payment — cash', amount: 35000, mode: 'cash' as const, bankIdx: null, date: '2026-03-18', time: '14:00:00' },
    ],
  },
]

function ensureSampleOutwardBills(db: Collections): boolean {
  const bills = [...(db.bills ?? [])]
  let settlements = [...(db.billSettlements ?? [])]
  let changed = false

  for (const sample of OUTWARD_SAMPLES) {
    const math = computeBill({
      netAmount: sample.netAmount,
      gstPercent: sample.gstPercent,
      commissionPercent: sample.commissionPercent,
      tdsPercent: sample.tdsPercent,
    })

    let bill = bills.find((b) => b.billNumber === sample.billNumber)
    if (!bill) {
      const date = sample.date()
      bill = {
        id: sample.id,
        direction: 'outward',
        date,
        billNumber: sample.billNumber,
        reference: sample.reference,
        vendorId: db.vendors?.[sample.vendorIdx]?.id ?? null,
        siteId: db.sites?.[sample.siteIdx]?.id ?? null,
        itemId: db.items?.[sample.itemIdx]?.id ?? null,
        netAmount: sample.netAmount,
        gstPercent: sample.gstPercent,
        gstAmount: math.gstAmount,
        totalAmount: math.totalAmount,
        commissionPercent: sample.commissionPercent,
        commissionAmount: math.commissionAmount,
        tdsPercent: sample.tdsPercent,
        tdsAmount: math.tdsAmount,
        billKind: sample.billKind,
        initialDueAmount: math.initialDueAmount,
        remainingAmount: sample.remainingAmount ?? math.initialDueAmount,
        status: sample.status,
        notes: sample.notes,
        createdAt: `${date}T00:00:00.000Z`,
      }
      bills.push(bill)
      changed = true
    }

    for (const s of sample.settlements) {
      if (settlements.some((x) => x.id === s.id)) continue
      const settleDate = 'date' in s && s.date ? s.date : bill.date
      const amount = s.amount ?? math.initialDueAmount
      settlements.push({
        id: s.id,
        billId: bill.id,
        date: settleDate,
        title: s.title,
        amount,
        mode: s.mode,
        bankId: s.bankIdx != null ? (db.banks?.[s.bankIdx]?.id ?? null) : null,
        notes: `Payment against ${sample.billNumber}`,
        linkedCashEntryId: null,
        linkedBankEntryId: null,
        createdAt: `${settleDate}T${s.time}.000Z`,
      })
      changed = true
    }
  }

  if (changed) {
    db.bills = bills
    db.billSettlements = settlements
  }

  return changed
}

/** Ensure loans collection exists on upgraded localStorage DBs. */
function ensureLoansCollection(db: Collections): boolean {
  if (!Array.isArray(db.loans)) {
    db.loans = []
    return true
  }
  return false
}

/** Seed demo loans when collection is empty on upgraded DBs. */
function ensureSampleLoans(db: Collections): boolean {
  const loans = db.loans ?? []
  if (loans.length > 0) return false
  const seeded = seedDB()
  if (!seeded.loans?.length) return false

  db.loans = seeded.loans
  const existingBankIds = new Set((db.bankEntries ?? []).map((e) => e.id))
  const loanBankEntries = (seeded.bankEntries ?? []).filter(
    (e) => e.source === 'loan' && !existingBankIds.has(e.id),
  )
  if (loanBankEntries.length) {
    db.bankEntries = [...(db.bankEntries ?? []), ...loanBankEntries]
  }
  return true
}

/** Ensure new Investor collections exist on upgraded localStorage DBs. */
function ensureInvestorCollections(db: Collections): boolean {
  let changed = false
  if (!Array.isArray(db.investors)) { db.investors = []; changed = true }
  if (!Array.isArray(db.investments)) { db.investments = []; changed = true }
  if (!Array.isArray(db.investmentTransactions)) { db.investmentTransactions = []; changed = true }
  return changed
}

/** Seed demo investors/investments/txs when collections are empty or still the thin default. */
function ensureSampleInvestorData(db: Collections): boolean {
  const investors = db.investors ?? []
  const investments = db.investments ?? []
  const txs = db.investmentTransactions ?? []

  // Already has the rich demo (identifiable sample note)
  if (investments.some((i) => i.notes === 'Jalna site partnership')) return false

  // User has built their own dataset — leave alone
  const looksCustom =
    investors.length > 2 || investments.length > 1 || txs.length > 1
  if (looksCustom && investors.length > 0) return false

  // Empty or thin first-version seed → replace with full demo
  const seeded = seedDB()
  db.investors = seeded.investors
  db.investments = seeded.investments
  db.investmentTransactions = seeded.investmentTransactions
  return true
}

/** Backfill demo txs for Sneha's 50k investment when it still has none. */
function ensureSnehaInvestmentTxs(db: Collections): boolean {
  const investments = db.investments ?? []
  const txs = db.investmentTransactions ?? []

  const target =
    investments.find((i) => i.id === 'invst_061') ||
    investments.find((i) => i.notes === 'Fresh investment — awaiting first payout') ||
    investments.find((i) => i.investmentAmount === 50000 && i.tentativeDealPercent === 12)

  if (!target) return false
  if (txs.some((t) => t.investmentId === target.id)) return false

  const today = new Date().toISOString().slice(0, 10)
  db.investmentTransactions = [
    ...txs,
    {
      id: 'invtx_sneha_1',
      investmentId: target.id,
      date: '2026-07-08',
      amount: 20000,
      paymentMode: 'cash',
      bankId: null,
      remarks: 'First installment — cash',
      runningGivenAmount: 20000,
      runningPendingAmount: 30000,
      runningProfitAmount: 0,
      createdBy: 'Admin',
      createdAt: '2026-07-08T10:00:00.000Z',
    },
    {
      id: 'invtx_sneha_2',
      investmentId: target.id,
      date: '2026-07-12',
      amount: 15000,
      paymentMode: 'bank',
      bankId: db.banks?.[0]?.id ?? null,
      remarks: 'Second installment — bank transfer',
      runningGivenAmount: 35000,
      runningPendingAmount: 15000,
      runningProfitAmount: 0,
      createdBy: 'Admin',
      createdAt: '2026-07-12T15:30:00.000Z',
    },
  ]
  db.investments = investments.map((i) =>
    i.id === target.id
      ? {
          ...i,
          givenAmount: 35000,
          pendingAmount: 15000,
          profitAmount: 0,
          profitPercent: 0,
          status: 'active' as const,
          notes: i.notes === 'Fresh investment — awaiting first payout' ? 'Latur camp seed capital' : i.notes,
          date: i.date || today,
        }
      : i,
  )
  return true
}

/** Backfill ccLimit on legacy bank records stored without the field. */
function ensureBanksHaveCcLimit(db: Collections): boolean {
  const banks = db.banks
  if (!Array.isArray(banks) || banks.length === 0) return false
  let changed = false
  db.banks = banks.map((b) => {
    if (b.ccLimit != null && Number.isFinite(b.ccLimit)) return b
    changed = true
    return { ...b, ccLimit: 0 }
  })
  return changed
}

/** Backfill fundingMode / bankId on legacy investments. */
function ensureInvestmentsHaveFundingMode(db: Collections): boolean {
  const investments = db.investments
  if (!Array.isArray(investments) || investments.length === 0) return false
  let changed = false
  db.investments = investments.map((i) => {
    if (i.fundingMode) return i
    changed = true
    return { ...i, fundingMode: 'cash' as const, bankId: i.bankId ?? null }
  })
  return changed
}

/** Backfill paymentMode on legacy investment payment transactions. */
function ensureInvestmentTxsHavePaymentMode(db: Collections): boolean {
  const txs = db.investmentTransactions
  if (!Array.isArray(txs) || txs.length === 0) return false
  let changed = false
  db.investmentTransactions = txs.map((t) => {
    if (t.paymentMode) return t
    changed = true
    const remarks = (t.remarks ?? '').toLowerCase()
    const paymentMode = remarks.includes('bank') ? ('bank' as const) : ('cash' as const)
    return {
      ...t,
      paymentMode,
      bankId: paymentMode === 'bank' ? (t.bankId ?? db.banks?.[0]?.id ?? null) : null,
    }
  })
  return changed
}

/** Insert sample multi-site income entries if missing (for existing local DBs). */
function ensureSampleSiteIncomeEntries(db: Collections): boolean {
  const entries = db.bankEntries ?? []
  const sites = db.sites ?? []
  const banks = db.banks ?? []
  const incomeCats = db.incomeCategories ?? []
  const incomeSubs = db.incomeSubCategories ?? []
  const employees = db.employees ?? []

  const beed = sites.find((s) => /beed/i.test(s.name) || s.district === 'Beed')
  const jalna = sites.find((s) => /jalna/i.test(s.name) || s.district === 'Jalna')
  const latur = sites.find((s) => /latur/i.test(s.name) || s.district === 'Latur')

  const incomeCat = incomeCats.find((c) => c.name === 'Income') ?? incomeCats[1]
  const depositCat = incomeCats.find((c) => c.name === 'Deposit') ?? incomeCats[0]
  const workSub = incomeSubs.find((s) => s.name === 'Work Income') ?? incomeSubs.find((s) => s.categoryId === incomeCat?.id)
  const bankDepositSub = incomeSubs.find((s) => s.name === 'Bank Deposit') ?? incomeSubs.find((s) => s.categoryId === depositCat?.id)
  const empId = employees[0]?.id ?? null

  const samples = [
    {
      id: 'bnk_site_income_beed',
      title: 'Beed site work income',
      date: '2026-02-03',
      amount: 200000,
      site: beed,
      bank: banks[1] ?? banks[0],
      categoryId: incomeCat?.id ?? null,
      subCategoryId: workSub?.id ?? null,
    },
    {
      id: 'bnk_site_income_jalna',
      title: 'Jalna pipeline receipt',
      date: '2026-02-18',
      amount: 150000,
      site: jalna,
      bank: banks[2] ?? banks[0],
      categoryId: incomeCat?.id ?? null,
      subCategoryId: workSub?.id ?? null,
    },
    {
      id: 'bnk_site_income_latur',
      title: 'Latur camp deposit',
      date: '2026-03-05',
      amount: 80000,
      site: latur,
      bank: banks[3] ?? banks[0],
      categoryId: depositCat?.id ?? null,
      subCategoryId: bankDepositSub?.id ?? null,
    },
  ]

  let changed = false
  const next = [...entries]
  for (const s of samples) {
    if (!s.site || !s.bank) continue
    if (next.some((e) => e.id === s.id || e.title === s.title)) continue
    next.push({
      id: s.id,
      date: s.date,
      title: s.title,
      entryType: 'credit',
      amount: s.amount,
      paymentMode: 'bank',
      bankId: s.bank.id,
      capexOpex: 'other',
      flowType: 'income',
      categoryId: s.categoryId,
      subCategoryId: s.subCategoryId,
      vendorId: null,
      siteId: s.site.id,
      paymentByEmployeeId: empId,
      paidByEmployeeId: null,
      source: 'manual',
      createdAt: `${s.date}T00:00:00.000Z`,
    })
    changed = true
  }
  if (changed) db.bankEntries = next
  return changed
}

function loadDB(): Collections {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      cache = JSON.parse(raw) as Collections
      let changed = false
      if (ensureInvestorCollections(cache)) changed = true
      if (ensureLoansCollection(cache)) changed = true
      if (ensureSampleLoans(cache)) changed = true
      if (ensureSampleInvestorData(cache)) changed = true
      if (ensureSnehaInvestmentTxs(cache)) changed = true
      if (ensureInvestmentsHaveFundingMode(cache)) changed = true
      if (ensureInvestmentTxsHavePaymentMode(cache)) changed = true
      if (ensureBanksHaveCcLimit(cache)) changed = true
      if (ensureSampleSiteIncomeEntries(cache)) changed = true
      if (Array.isArray(cache.bills)) {
        const migrated = migrateBills(cache.bills)
        if (migrated.changed) {
          cache.bills = migrated.bills
          changed = true
        }
        if (ensureSampleOutwardBills(cache)) changed = true
      }
      if (changed) persist()
      return cache
    }
  } catch {
    /* corrupt storage — fall through to seed */
  }
  cache = seedDB()
  persist()
  return cache
}

function persist() {
  if (cache) localStorage.setItem(DB_KEY, JSON.stringify(cache))
}

function emit() {
  listeners.forEach((l) => l())
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Stable snapshot of one collection (reference only changes on mutation). */
export function getCollection<K extends CollectionName>(name: K): Collections[K] {
  return loadDB()[name]
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id_' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

type Insertable<K extends CollectionName> = Omit<Collections[K][number], 'id' | 'createdAt'> &
  Partial<Pick<Collections[K][number], 'id' | 'createdAt'>>

export function insert<K extends CollectionName>(name: K, row: Insertable<K>): Collections[K][number] {
  const db = loadDB()
  const record = {
    id: newId(),
    createdAt: new Date().toISOString(),
    ...row,
  } as Collections[K][number]
  // replace the array (new reference) so subscribers re-render
  db[name] = [...db[name], record] as Collections[K]
  persist()
  emit()
  return record
}

export function update<K extends CollectionName>(
  name: K,
  id: string,
  patch: Partial<Collections[K][number]>,
): void {
  const db = loadDB()
  db[name] = db[name].map((r) => (r.id === id ? { ...r, ...patch } : r)) as Collections[K]
  persist()
  emit()
}

export function remove<K extends CollectionName>(name: K, id: string): void {
  const db = loadDB()
  db[name] = db[name].filter((r) => r.id !== id) as Collections[K]
  persist()
  emit()
}

export function getById<K extends CollectionName>(name: K, id?: string | null): Collections[K][number] | undefined {
  if (!id) return undefined
  return loadDB()[name].find((r) => r.id === id)
}

// ---- Settings --------------------------------------------------------------

export function getSettings(): Settings {
  if (settingsCache) return settingsCache
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    settingsCache = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS }
  } catch {
    settingsCache = { ...DEFAULT_SETTINGS }
  }
  return settingsCache!
}

export function saveSettings(patch: Partial<Settings>): void {
  settingsCache = { ...getSettings(), ...patch }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsCache))
  emit()
}

/** Re-read collections + settings from localStorage and notify subscribers. */
export function reloadFromStorage(): void {
  cache = null
  settingsCache = null
  loadDB()
  getSettings()
  emit()
}

// ---- Danger zone / utilities ----------------------------------------------

export function resetToSeed(): void {
  cache = seedDB()
  persist()
  emit()
}

export function clearAll(): void {
  cache = {
    banks: [], incomeCategories: [], incomeSubCategories: [], expenseCategories: [],
    expenseSubCategories: [], sites: [], employeeCategories: [], employees: [],
    vendorCategories: [], vendors: [], items: [], bankEntries: [], cashEntries: [],
    bills: [], billSettlements: [],
    investors: [], investments: [], investmentTransactions: [],
    loans: [],
    users: cache?.users ?? seedDB().users, // keep the login user
  }
  persist()
  emit()
}
