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

/** Insert sample multi-site income/expense entries for FY 2026-27 (existing local DBs). */
function ensureSampleSiteIncomeEntries(db: Collections): boolean {
  const sites = db.sites ?? []
  const banks = db.banks ?? []
  const incomeCats = db.incomeCategories ?? []
  const incomeSubs = db.incomeSubCategories ?? []
  const expenseCats = db.expenseCategories ?? []
  const expenseSubs = db.expenseSubCategories ?? []
  const employees = db.employees ?? []
  const vendors = db.vendors ?? []

  const aurangabad = sites.find((s) => /aurangabad/i.test(s.name) || s.district === 'Aurangabad')
  const beed = sites.find((s) => /beed/i.test(s.name) || s.district === 'Beed')
  const jalna = sites.find((s) => /jalna/i.test(s.name) || s.district === 'Jalna')
  const latur = sites.find((s) => /latur/i.test(s.name) || s.district === 'Latur')

  const incomeCat = incomeCats.find((c) => c.name === 'Income') ?? incomeCats[1]
  const depositCat = incomeCats.find((c) => c.name === 'Deposit') ?? incomeCats[0]
  const commissionCat = incomeCats.find((c) => c.name === 'Commission') ?? incomeCats[2]
  const consultancyCat = incomeCats.find((c) => c.name === 'Consultancy') ?? incomeCats[3]
  const capitalCat = incomeCats.find((c) => c.name === 'Capital') ?? incomeCats[4]
  const workExp = expenseCats.find((c) => c.name === 'Work') ?? expenseCats[0]
  const salaryExp = expenseCats.find((c) => c.name === 'Salary') ?? expenseCats[1]
  const lightExp = expenseCats.find((c) => c.name === 'Light Bill') ?? expenseCats[2]
  const rentExp = expenseCats.find((c) => c.name === 'House Rent') ?? expenseCats[3]

  const workSub = incomeSubs.find((s) => s.name === 'Work Income') ?? incomeSubs.find((s) => s.categoryId === incomeCat?.id)
  const bankDepositSub = incomeSubs.find((s) => s.name === 'Bank Deposit') ?? incomeSubs.find((s) => s.categoryId === depositCat?.id)
  const commissionSub = incomeSubs.find((s) => s.name === 'Bill Commission') ?? incomeSubs.find((s) => s.categoryId === commissionCat?.id)
  const capitalSub = incomeSubs.find((s) => s.name === 'Owner Capital') ?? incomeSubs.find((s) => s.categoryId === capitalCat?.id)
  const layingSub = expenseSubs.find((s) => /laying/i.test(s.name)) ?? expenseSubs.find((s) => s.categoryId === workExp?.id)
  const salarySub = expenseSubs.find((s) => /salary/i.test(s.name)) ?? expenseSubs.find((s) => s.categoryId === salaryExp?.id)
  const rentSub = expenseSubs.find((s) => /camp house/i.test(s.name)) ?? expenseSubs.find((s) => s.categoryId === rentExp?.id)
  const empId = employees[0]?.id ?? null
  const paidById = employees[2]?.id ?? employees[1]?.id ?? null
  const cashHandlerId = employees[1]?.id ?? null

  let changed = false
  const bankNext = [...(db.bankEntries ?? [])]
  const cashNext = [...(db.cashEntries ?? [])]

  // Move legacy sample rows into the current FY so P&L filters include them.
  const dateFixes: Array<{ title: string; date: string }> = [
    { title: 'Owner capital deposit', date: '2026-04-05' },
    { title: 'Payment for laying work', date: '2026-04-18' },
    { title: 'Light bill payment', date: '2026-05-12' },
    { title: 'Beed site work income', date: '2026-05-03' },
    { title: 'Jalna pipeline receipt', date: '2026-06-18' },
    { title: 'Latur camp deposit', date: '2026-07-05' },
    { title: 'Cash received from site owner', date: '2026-04-06' },
    { title: 'Staff salary paid in cash', date: '2026-04-10' },
  ]
  for (const fix of dateFixes) {
    for (const list of [bankNext, cashNext]) {
      const idx = list.findIndex((e) => e.title === fix.title && e.date < '2026-04-01')
      if (idx >= 0) {
        list[idx] = { ...list[idx], date: fix.date }
        changed = true
      }
    }
  }

  // Convert uncategorized Aurangabad FY income into categorized demo rows.
  if (aurangabad && incomeCat) {
    const isAbdFyUncategorizedIncome = (e: {
      id?: string
      siteId?: string | null
      flowType?: string
      entryType?: string
      categoryId?: string | null
      date?: string
      title?: string
    }) => (
      e.siteId === aurangabad.id
      && e.flowType === 'income'
      && e.entryType === 'credit'
      && !e.categoryId
      && (e.date ?? '') >= '2026-04-01'
      && (e.date ?? '') <= '2027-03-31'
      && !String(e.id ?? '').startsWith('bnk_abd_')
      && !String(e.id ?? '').startsWith('csh_abd_')
    )

    const hasAbdDemoIncome = bankNext.some((e) => e.id === 'bnk_abd_work_income')
      || cashNext.some((e) => e.id === 'csh_abd_consultancy')

    if (!hasAbdDemoIncome) {
      let converted = false
      for (const list of [bankNext, cashNext]) {
        for (let i = 0; i < list.length; i++) {
          if (!isAbdFyUncategorizedIncome(list[i])) continue
          if (!converted) {
            // Keep the first uncategorized row as Work Income (part of the 20k demo split).
            list[i] = {
              ...list[i],
              id: list === bankNext ? 'bnk_abd_work_income' : list[i].id,
              title: 'Aurangabad Zone 1 work income',
              date: '2026-05-12',
              amount: 10000,
              categoryId: incomeCat.id,
              subCategoryId: workSub?.id ?? null,
            }
            converted = true
            changed = true
          } else {
            // Drop extra uncategorized FY income so demo totals stay clean.
            list.splice(i, 1)
            i--
            changed = true
          }
        }
      }
    } else {
      // Demo rows already exist — just categorize leftover uncategorized site income.
      for (const list of [bankNext, cashNext]) {
        for (let i = 0; i < list.length; i++) {
          if (!isAbdFyUncategorizedIncome(list[i])) continue
          list[i] = {
            ...list[i],
            categoryId: incomeCat.id,
            subCategoryId: workSub?.id ?? null,
          }
          changed = true
        }
      }
    }
  }

  const bankSamples = [
    {
      id: 'bnk_abd_work_income',
      title: 'Aurangabad Zone 1 work income',
      date: '2026-05-12',
      amount: 10000,
      site: aurangabad,
      bank: banks[0],
      categoryId: incomeCat?.id ?? null,
      subCategoryId: workSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'bnk_abd_deposit',
      title: 'Aurangabad Zone 1 bank deposit',
      date: '2026-06-08',
      amount: 5000,
      site: aurangabad,
      bank: banks[0],
      categoryId: depositCat?.id ?? null,
      subCategoryId: bankDepositSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'bnk_abd_commission',
      title: 'Aurangabad Zone 1 commission',
      date: '2026-07-02',
      amount: 3000,
      site: aurangabad,
      bank: banks[0],
      categoryId: commissionCat?.id ?? null,
      subCategoryId: commissionSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'bnk_abd_light_bill',
      title: 'Aurangabad Zone 1 light bill',
      date: '2026-05-20',
      amount: 200,
      site: aurangabad,
      bank: banks[0],
      categoryId: lightExp?.id ?? null,
      subCategoryId: null,
      entryType: 'debit' as const,
      flowType: 'expense' as const,
      capexOpex: 'opex' as const,
    },
    {
      id: 'bnk_abd_house_rent',
      title: 'Aurangabad Zone 1 house rent',
      date: '2026-06-01',
      amount: 180,
      site: aurangabad,
      bank: banks[0],
      categoryId: rentExp?.id ?? null,
      subCategoryId: rentSub?.id ?? null,
      entryType: 'debit' as const,
      flowType: 'expense' as const,
      capexOpex: 'opex' as const,
    },
    {
      id: 'bnk_site_income_beed',
      title: 'Beed site work income',
      date: '2026-05-03',
      amount: 200000,
      site: beed,
      bank: banks[1] ?? banks[0],
      categoryId: incomeCat?.id ?? null,
      subCategoryId: workSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'bnk_site_income_jalna',
      title: 'Jalna pipeline receipt',
      date: '2026-06-18',
      amount: 150000,
      site: jalna,
      bank: banks[2] ?? banks[0],
      categoryId: incomeCat?.id ?? null,
      subCategoryId: workSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'bnk_site_income_latur',
      title: 'Latur camp deposit',
      date: '2026-07-05',
      amount: 80000,
      site: latur,
      bank: banks[3] ?? banks[0],
      categoryId: depositCat?.id ?? null,
      subCategoryId: bankDepositSub?.id ?? null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
  ]

  for (const s of bankSamples) {
    if (!s.site || !s.bank || !s.categoryId) continue
    const existsInBank = bankNext.some((e) => e.id === s.id || e.title === s.title)
    const existsInCash = s.flowType === 'income'
      && cashNext.some((e) => e.title === s.title)
    if (existsInBank || existsInCash) {
      // Ensure existing sample rows keep FY dates + categories.
      const idx = bankNext.findIndex((e) => e.id === s.id || e.title === s.title)
      if (idx >= 0) {
        const cur = bankNext[idx]
        if (cur.date !== s.date || cur.categoryId !== s.categoryId || cur.siteId !== s.site.id) {
          bankNext[idx] = {
            ...cur,
            date: s.date,
            categoryId: s.categoryId,
            subCategoryId: s.subCategoryId,
            siteId: s.site.id,
            amount: s.amount,
            entryType: s.entryType,
            flowType: s.flowType,
          }
          changed = true
        }
      } else if (existsInCash) {
        const cidx = cashNext.findIndex((e) => e.title === s.title)
        if (cidx >= 0) {
          const cur = cashNext[cidx]
          if (cur.date !== s.date || cur.categoryId !== s.categoryId || cur.amount !== s.amount) {
            cashNext[cidx] = {
              ...cur,
              date: s.date,
              categoryId: s.categoryId,
              subCategoryId: s.subCategoryId,
              siteId: s.site.id,
              amount: s.amount,
              entryType: s.entryType,
              flowType: s.flowType,
            }
            changed = true
          }
        }
      }
      continue
    }
    bankNext.push({
      id: s.id,
      date: s.date,
      title: s.title,
      entryType: s.entryType,
      amount: s.amount,
      paymentMode: 'bank',
      bankId: s.bank.id,
      capexOpex: s.capexOpex,
      flowType: s.flowType,
      categoryId: s.categoryId,
      subCategoryId: s.subCategoryId,
      vendorId: s.flowType === 'expense' ? (vendors[0]?.id ?? null) : null,
      siteId: s.site.id,
      paymentByEmployeeId: s.entryType === 'credit' ? empId : null,
      paidByEmployeeId: s.entryType === 'debit' ? paidById : null,
      source: 'manual',
      createdAt: `${s.date}T00:00:00.000Z`,
    })
    changed = true
  }

  const cashSamples = [
    {
      id: 'csh_abd_consultancy',
      title: 'Aurangabad Zone 1 consultancy',
      date: '2026-07-10',
      amount: 2000,
      site: aurangabad,
      categoryId: consultancyCat?.id ?? null,
      subCategoryId: null,
      entryType: 'credit' as const,
      flowType: 'income' as const,
      capexOpex: 'other' as const,
    },
    {
      id: 'csh_abd_work_expense',
      title: 'Aurangabad Zone 1 site work expense',
      date: '2026-05-15',
      amount: 800,
      site: aurangabad,
      categoryId: workExp?.id ?? null,
      subCategoryId: layingSub?.id ?? null,
      entryType: 'debit' as const,
      flowType: 'expense' as const,
      capexOpex: 'opex' as const,
    },
    {
      id: 'csh_abd_salary',
      title: 'Aurangabad Zone 1 staff salary',
      date: '2026-06-05',
      amount: 500,
      site: aurangabad,
      categoryId: salaryExp?.id ?? null,
      subCategoryId: salarySub?.id ?? null,
      entryType: 'debit' as const,
      flowType: 'expense' as const,
      capexOpex: 'opex' as const,
    },
  ]

  for (const s of cashSamples) {
    if (!s.site || !s.categoryId) continue
    if (cashNext.some((e) => e.id === s.id || e.title === s.title)) {
      const idx = cashNext.findIndex((e) => e.id === s.id || e.title === s.title)
      if (idx >= 0) {
        const cur = cashNext[idx]
        if (cur.date !== s.date || cur.categoryId !== s.categoryId || cur.siteId !== s.site.id) {
          cashNext[idx] = {
            ...cur,
            date: s.date,
            categoryId: s.categoryId,
            subCategoryId: s.subCategoryId,
            siteId: s.site.id,
            amount: s.amount,
            entryType: s.entryType,
            flowType: s.flowType,
          }
          changed = true
        }
      }
      continue
    }
    cashNext.push({
      id: s.id,
      date: s.date,
      title: s.title,
      entryType: s.entryType,
      amount: s.amount,
      flowType: s.flowType,
      categoryId: s.categoryId,
      subCategoryId: s.subCategoryId,
      vendorId: s.flowType === 'expense' ? (vendors[0]?.id ?? null) : null,
      siteId: s.site.id,
      receiverEmployeeId: cashHandlerId,
      paymentByEmployeeId: empId,
      capexOpex: s.capexOpex,
      source: 'manual',
      createdAt: `${s.date}T00:00:00.000Z`,
    })
    changed = true
  }

  // Ensure owner capital / laying / cash seed rows for Aurangabad exist with categories in FY.
  if (aurangabad && banks[0] && capitalCat) {
    const capitalTitle = 'Owner capital deposit'
    if (!bankNext.some((e) => e.title === capitalTitle)) {
      bankNext.push({
        id: 'bnk_abd_owner_capital',
        date: '2026-04-05',
        title: capitalTitle,
        entryType: 'credit',
        amount: 500000,
        paymentMode: 'bank',
        bankId: banks[0].id,
        capexOpex: 'other',
        flowType: 'income',
        categoryId: capitalCat.id,
        subCategoryId: capitalSub?.id ?? null,
        vendorId: null,
        siteId: aurangabad.id,
        paymentByEmployeeId: empId,
        paidByEmployeeId: null,
        source: 'manual',
        createdAt: '2026-04-05T00:00:00.000Z',
      })
      changed = true
    }
  }

  // Categorize any remaining site-linked entries that still lack a category.
  const assignCategory = <T extends {
    siteId?: string | null
    flowType?: string
    entryType?: string
    categoryId?: string | null
    subCategoryId?: string | null
  }>(list: T[]) => {
    for (let i = 0; i < list.length; i++) {
      const e = list[i]
      if (!e.siteId || e.categoryId) continue
      if (e.flowType === 'income' && e.entryType === 'credit' && incomeCat) {
        list[i] = { ...e, categoryId: incomeCat.id, subCategoryId: workSub?.id ?? null }
        changed = true
      } else if (e.flowType === 'expense' && e.entryType === 'debit' && workExp) {
        list[i] = { ...e, categoryId: workExp.id, subCategoryId: layingSub?.id ?? null }
        changed = true
      }
    }
  }
  assignCategory(bankNext)
  assignCategory(cashNext)

  if (changed) {
    db.bankEntries = bankNext
    db.cashEntries = cashNext
  }
  return changed
}

function ensurePhase2MasterCollections(db: Collections): boolean {
  let changed = false
  const seeded = seedDB()
  if (!Array.isArray(db.districts)) { db.districts = seeded.districts; changed = true }
  if (!Array.isArray(db.categories)) { db.categories = seeded.categories; changed = true }
  if (!Array.isArray(db.subCategories)) { db.subCategories = seeded.subCategories; changed = true }
  if (!Array.isArray(db.agencies)) { db.agencies = seeded.agencies; changed = true }
  if (!Array.isArray(db.roles)) { db.roles = seeded.roles; changed = true }
  return changed
}

function loadDB(): Collections {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      cache = JSON.parse(raw) as Collections
      let changed = false
      if (ensurePhase2MasterCollections(cache)) changed = true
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

/** Replace a collection snapshot (e.g. after API sync) and notify subscribers. */
export function replaceCollection<K extends CollectionName>(name: K, rows: Collections[K]): void {
  const db = loadDB()
  db[name] = rows
  persist()
  emit()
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
    banks: [], districts: [], categories: [], subCategories: [], agencies: [], roles: [],
    incomeCategories: [], incomeSubCategories: [], expenseCategories: [],
    expenseSubCategories: [], sites: [], secondarySites: [], employeeCategories: [], employees: [],
    vendorCategories: [], vendors: [], items: [], bankEntries: [], cashEntries: [],
    bills: [], billSettlements: [],
    investors: [], investments: [], investmentTransactions: [],
    loans: [],
    users: cache?.users ?? seedDB().users, // keep the login user
  }
  persist()
  emit()
}
