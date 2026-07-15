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

/** Insert sample Bill Outward (today) + two settlements if missing — for existing local DBs. */
function ensureSampleOutwardBill(db: Collections): boolean {
  const bills = db.bills ?? []
  const settlements = db.billSettlements ?? []
  const today = new Date().toISOString().slice(0, 10)
  let changed = false

  let outward = bills.find((b) => b.billNumber === 'OUT-1001')
  if (!outward && !bills.some((b) => b.direction === 'outward')) {
    const vendorId = db.vendors?.[0]?.id ?? null
    const siteId = db.sites?.[3]?.id ?? db.sites?.[0]?.id ?? null
    const itemId = db.items?.[1]?.id ?? db.items?.[0]?.id ?? null
    const math = computeBill({
      netAmount: 250000,
      gstPercent: 18,
      commissionPercent: 2,
      tdsPercent: 0,
    })
    outward = {
      id: 'bill_out_sample',
      direction: 'outward',
      date: today,
      billNumber: 'OUT-1001',
      reference: 'REF-O1',
      vendorId,
      siteId,
      itemId,
      netAmount: 250000,
      gstPercent: 18,
      gstAmount: math.gstAmount,
      totalAmount: math.totalAmount,
      commissionPercent: 2,
      commissionAmount: math.commissionAmount,
      tdsPercent: 0,
      tdsAmount: 0,
      billKind: 'purchase',
      initialDueAmount: math.initialDueAmount,
      remainingAmount: 50000,
      status: 'partial',
      notes: 'Sample outward bill for today',
      createdAt: new Date().toISOString(),
    }
    db.bills = [...bills, outward]
    changed = true
  }

  if (!outward) return changed

  const hasSampleSettlements = settlements.some(
    (s) => s.billId === outward!.id && (s.id === 'set_out_1' || s.id === 'set_out_2' || s.amount === 145000 || s.amount === 50000),
  )
  // Prefer unique ids; if neither sample settlement exists for this bill, add both
  const existingForBill = settlements.filter((s) => s.billId === outward!.id)
  if (existingForBill.length === 0) {
    const bankId = db.banks?.[0]?.id ?? null
    db.billSettlements = [
      ...settlements,
      {
        id: 'set_out_1',
        billId: outward.id,
        date: today,
        title: 'First payment — bank transfer',
        amount: 145000,
        mode: 'bank',
        bankId,
        notes: 'Partial payment against OUT-1001',
        linkedCashEntryId: null,
        linkedBankEntryId: null,
        createdAt: `${today}T08:00:00.000Z`,
      },
      {
        id: 'set_out_2',
        billId: outward.id,
        date: today,
        title: 'Second payment — cash',
        amount: 50000,
        mode: 'cash',
        bankId: null,
        notes: 'Cash payment against OUT-1001',
        linkedCashEntryId: null,
        linkedBankEntryId: null,
        createdAt: `${today}T10:00:00.000Z`,
      },
    ]
    // Keep bill totals in sync with settlements
    const due = outward.initialDueAmount ?? 245000
    db.bills = db.bills.map((b) =>
      b.id === outward!.id
        ? { ...b, remainingAmount: Math.max(0, due - 145000 - 50000), status: 'partial' as const }
        : b,
    )
    changed = true
  } else if (!hasSampleSettlements) {
    // bill already had other settlements — leave alone
  }

  return changed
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

function loadDB(): Collections {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      cache = JSON.parse(raw) as Collections
      let changed = false
      if (ensureInvestorCollections(cache)) changed = true
      if (ensureSampleInvestorData(cache)) changed = true
      if (ensureSnehaInvestmentTxs(cache)) changed = true
      if (Array.isArray(cache.bills)) {
        const migrated = migrateBills(cache.bills)
        if (migrated.changed) {
          cache.bills = migrated.bills
          changed = true
        }
        if (ensureSampleOutwardBill(cache)) changed = true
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
    users: cache?.users ?? seedDB().users, // keep the login user
  }
  persist()
  emit()
}
