import type { Collections } from '../types'
import { computeBill } from '../lib/calc'

// Deterministic id helper for seed data (real rows use crypto.randomUUID)
let n = 0
const sid = (p: string) => `${p}_${(++n).toString().padStart(3, '0')}`
const now = '2026-01-01T00:00:00.000Z'
const base = { createdAt: now }

// ---- Masters ---------------------------------------------------------------

const banks = [
  { id: sid('bank'), name: 'HDFC Aurangabad', accountNumber: '501000123456', ifsc: 'HDFC0001234', branchAddress: 'Jalna Road, Aurangabad', openingBalance: 1250000, ccLimit: 0, status: 'active' as const, ...base },
  { id: sid('bank'), name: 'SBI Beed', accountNumber: '302000987654', ifsc: 'SBIN0005678', branchAddress: 'Main Road, Beed', openingBalance: 640000, ccLimit: 0, status: 'active' as const, ...base },
  { id: sid('bank'), name: 'ICICI Jalna', accountNumber: '110000456789', ifsc: 'ICIC0009012', branchAddress: 'Station Road, Jalna', openingBalance: 380000, ccLimit: 0, status: 'active' as const, ...base },
  { id: sid('bank'), name: 'Bank of Maharashtra Latur', accountNumber: '600000112233', ifsc: 'MAHB0003456', branchAddress: 'Ganj Golai, Latur', openingBalance: 210000, ccLimit: 0, status: 'active' as const, ...base },
]

const incomeCategories = [
  { id: sid('inc'), name: 'Deposit', status: 'active' as const, ...base },
  { id: sid('inc'), name: 'Income', status: 'active' as const, ...base },
  { id: sid('inc'), name: 'Commission', status: 'active' as const, ...base },
  { id: sid('inc'), name: 'Consultancy', status: 'active' as const, ...base },
  { id: sid('inc'), name: 'Capital', status: 'active' as const, ...base },
]

const incomeSubCategories = [
  { id: sid('incsub'), name: 'Bank Deposit', categoryId: incomeCategories[0].id, status: 'active' as const, ...base },
  { id: sid('incsub'), name: 'Cash Deposit', categoryId: incomeCategories[0].id, status: 'active' as const, ...base },
  { id: sid('incsub'), name: 'Work Income', categoryId: incomeCategories[1].id, status: 'active' as const, ...base },
  { id: sid('incsub'), name: 'Bill Commission', categoryId: incomeCategories[2].id, status: 'active' as const, ...base },
  { id: sid('incsub'), name: 'Owner Capital', categoryId: incomeCategories[4].id, status: 'active' as const, ...base },
]

const expenseCategories = [
  { id: sid('exp'), name: 'Work', status: 'active' as const, ...base },
  { id: sid('exp'), name: 'Salary', status: 'active' as const, ...base },
  { id: sid('exp'), name: 'Light Bill', status: 'active' as const, ...base },
  { id: sid('exp'), name: 'House Rent', status: 'active' as const, ...base },
]

const expenseSubCategories = [
  { id: sid('expsub'), name: 'Sub Work - Laying', categoryId: expenseCategories[0].id, status: 'active' as const, ...base },
  { id: sid('expsub'), name: 'Sub Work - Digging', categoryId: expenseCategories[0].id, status: 'active' as const, ...base },
  { id: sid('expsub'), name: 'Staff Salary', categoryId: expenseCategories[1].id, status: 'active' as const, ...base },
  { id: sid('expsub'), name: 'Camp House Rent', categoryId: expenseCategories[3].id, status: 'active' as const, ...base },
  { id: sid('expsub'), name: 'Store House Rent', categoryId: expenseCategories[3].id, status: 'active' as const, ...base },
]

const sites = [
  { id: sid('site'), name: 'Aurangabad Zone 1', district: 'district_seed_1', status: 'active' as const, ...base },
  { id: sid('site'), name: 'Beed Rural Cluster', district: 'district_seed_2', status: 'active' as const, ...base },
  { id: sid('site'), name: 'Jalna Pipeline', district: 'district_seed_3', status: 'active' as const, ...base },
  { id: sid('site'), name: 'Latur Camp', district: 'district_seed_4', status: 'active' as const, ...base },
]

const employeeCategories = [
  { id: sid('empcat'), name: 'Site Owner', status: 'active' as const, ...base },
  { id: sid('empcat'), name: 'Cash Handler', status: 'active' as const, ...base },
  { id: sid('empcat'), name: 'Supervisor', status: 'active' as const, ...base },
]

const employees = [
  { id: sid('emp'), name: 'Alkesh Patil', categoryId: employeeCategories[0].id, phone: '9822011111', status: 'active' as const, ...base },
  { id: sid('emp'), name: 'Ramesh Kadam', categoryId: employeeCategories[1].id, phone: '9822022222', status: 'active' as const, ...base },
  { id: sid('emp'), name: 'Suresh Jadhav', categoryId: employeeCategories[2].id, phone: '9822033333', status: 'active' as const, ...base },
]

const vendorCategories = [
  { id: sid('vencat'), name: 'Contractor', status: 'active' as const, ...base },
  { id: sid('vencat'), name: 'Electrician', status: 'active' as const, ...base },
  { id: sid('vencat'), name: 'Material Supplier', status: 'active' as const, ...base },
]

const vendors = [
  { id: sid('ven'), name: 'Shivaji Constructions', categoryId: vendorCategories[0].id, phone: '9011011111', status: 'active' as const, ...base },
  { id: sid('ven'), name: 'Bharat Electricals', categoryId: vendorCategories[1].id, phone: '9011022222', status: 'active' as const, ...base },
  { id: sid('ven'), name: 'Maharashtra Cement Depot', categoryId: vendorCategories[2].id, phone: '9011033333', status: 'active' as const, ...base },
]

const items = [
  { id: sid('item'), name: 'Cement', unit: 'Bag', status: 'active' as const, ...base },
  { id: sid('item'), name: 'Steel Rod', unit: 'Kg', status: 'active' as const, ...base },
  { id: sid('item'), name: 'PVC Pipe', unit: 'Meter', status: 'active' as const, ...base },
]

const users = [
  { id: sid('user'), email: 'admin@finerp.local', password: 'admin123', name: 'Admin', role: 'admin', ...base },
]

// ---- Sample transactions ---------------------------------------------------

const bankEntries = [
  {
    id: sid('bnk'), date: '2026-04-05', title: 'Owner capital deposit', entryType: 'credit' as const,
    amount: 500000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[4].id, subCategoryId: incomeSubCategories[4].id,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, ...base,
  },
  {
    id: 'bnk_abd_work_income', date: '2026-05-12', title: 'Aurangabad Zone 1 work income', entryType: 'credit' as const,
    amount: 10000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[1].id, subCategoryId: incomeSubCategories[2].id,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, createdAt: '2026-05-12T00:00:00.000Z',
  },
  {
    id: 'bnk_abd_deposit', date: '2026-06-08', title: 'Aurangabad Zone 1 bank deposit', entryType: 'credit' as const,
    amount: 5000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[0].id, subCategoryId: incomeSubCategories[0].id,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, createdAt: '2026-06-08T00:00:00.000Z',
  },
  {
    id: 'bnk_abd_commission', date: '2026-07-02', title: 'Aurangabad Zone 1 commission', entryType: 'credit' as const,
    amount: 3000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[2].id, subCategoryId: incomeSubCategories[3].id,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, createdAt: '2026-07-02T00:00:00.000Z',
  },
  {
    id: sid('bnk'), date: '2026-04-18', title: 'Payment for laying work', entryType: 'debit' as const,
    amount: 180000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'capex' as const,
    flowType: 'expense' as const, categoryId: expenseCategories[0].id, subCategoryId: expenseSubCategories[0].id,
    vendorId: vendors[0].id, siteId: sites[0].id, paymentByEmployeeId: null, paidByEmployeeId: employees[2].id,
    source: 'manual' as const, ...base,
  },
  {
    id: 'bnk_abd_light_bill', date: '2026-05-20', title: 'Aurangabad Zone 1 light bill', entryType: 'debit' as const,
    amount: 200, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'opex' as const,
    flowType: 'expense' as const, categoryId: expenseCategories[2].id, subCategoryId: null,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: null, paidByEmployeeId: employees[1].id,
    source: 'manual' as const, createdAt: '2026-05-20T00:00:00.000Z',
  },
  {
    id: 'bnk_abd_house_rent', date: '2026-06-01', title: 'Aurangabad Zone 1 house rent', entryType: 'debit' as const,
    amount: 180, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'opex' as const,
    flowType: 'expense' as const, categoryId: expenseCategories[3].id, subCategoryId: expenseSubCategories[3].id,
    vendorId: null, siteId: sites[0].id, paymentByEmployeeId: null, paidByEmployeeId: employees[1].id,
    source: 'manual' as const, createdAt: '2026-06-01T00:00:00.000Z',
  },
  {
    id: sid('bnk'), date: '2026-05-12', title: 'Light bill payment', entryType: 'debit' as const,
    amount: 24000, paymentMode: 'bank' as const, bankId: banks[1].id, capexOpex: 'opex' as const,
    flowType: 'expense' as const, categoryId: expenseCategories[2].id, subCategoryId: null,
    vendorId: null, siteId: sites[1].id, paymentByEmployeeId: null, paidByEmployeeId: employees[1].id,
    source: 'manual' as const, ...base,
  },
  {
    id: sid('bnk'), date: '2026-05-03', title: 'Beed site work income', entryType: 'credit' as const,
    amount: 200000, paymentMode: 'bank' as const, bankId: banks[1].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[1].id, subCategoryId: incomeSubCategories[2].id,
    vendorId: null, siteId: sites[1].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, ...base,
  },
  {
    id: sid('bnk'), date: '2026-06-18', title: 'Jalna pipeline receipt', entryType: 'credit' as const,
    amount: 150000, paymentMode: 'bank' as const, bankId: banks[2].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[1].id, subCategoryId: incomeSubCategories[2].id,
    vendorId: null, siteId: sites[2].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, ...base,
  },
  {
    id: sid('bnk'), date: '2026-07-05', title: 'Latur camp deposit', entryType: 'credit' as const,
    amount: 80000, paymentMode: 'bank' as const, bankId: banks[3].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: incomeCategories[0].id, subCategoryId: incomeSubCategories[0].id,
    vendorId: null, siteId: sites[3].id, paymentByEmployeeId: employees[0].id, paidByEmployeeId: null,
    source: 'manual' as const, ...base,
  },
  {
    id: 'bnk_loan_taken_hdfc', date: '2026-04-01', title: '[Loan] CC limit draw — HDFC Aurangabad', entryType: 'credit' as const,
    amount: 150000, paymentMode: 'bank' as const, bankId: banks[0].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: null, subCategoryId: null,
    vendorId: null, siteId: null, paymentByEmployeeId: null, paidByEmployeeId: null,
    reference: 'LN-001', source: 'loan' as const, billId: null, ...base,
  },
  {
    id: 'bnk_loan_taken_party', date: '2026-04-10', title: '[Loan] Loan taken — Shivaji Constructions', entryType: 'credit' as const,
    amount: 80000, paymentMode: 'bank' as const, bankId: banks[1].id, capexOpex: 'other' as const,
    flowType: 'income' as const, categoryId: null, subCategoryId: null,
    vendorId: vendors[0].id, siteId: null, paymentByEmployeeId: null, paidByEmployeeId: null,
    reference: 'LN-002', source: 'loan' as const, billId: null, ...base,
  },
  {
    id: 'bnk_loan_given', date: '2026-05-05', title: '[Loan] Loan given — Bharat Electricals', entryType: 'debit' as const,
    amount: 45000, paymentMode: 'bank' as const, bankId: banks[2].id, capexOpex: 'other' as const,
    flowType: 'expense' as const, categoryId: null, subCategoryId: null,
    vendorId: vendors[1].id, siteId: null, paymentByEmployeeId: null, paidByEmployeeId: null,
    reference: 'LN-003', source: 'loan' as const, billId: null, ...base,
  },
]

const cashEntries = [
  {
    id: sid('csh'), date: '2026-04-06', title: 'Cash received from site owner', entryType: 'credit' as const,
    amount: 50000, flowType: 'income' as const, categoryId: incomeCategories[1].id, subCategoryId: incomeSubCategories[2].id,
    vendorId: null, siteId: sites[0].id, receiverEmployeeId: employees[1].id, paymentByEmployeeId: employees[0].id,
    capexOpex: 'other' as const, source: 'manual' as const, ...base,
  },
  {
    id: 'csh_abd_consultancy', date: '2026-07-10', title: 'Aurangabad Zone 1 consultancy', entryType: 'credit' as const,
    amount: 2000, flowType: 'income' as const, categoryId: incomeCategories[3].id, subCategoryId: null,
    vendorId: null, siteId: sites[0].id, receiverEmployeeId: employees[1].id, paymentByEmployeeId: employees[0].id,
    capexOpex: 'other' as const, source: 'manual' as const, createdAt: '2026-07-10T00:00:00.000Z',
  },
  {
    id: sid('csh'), date: '2026-04-10', title: 'Staff salary paid in cash', entryType: 'debit' as const,
    amount: 32000, flowType: 'expense' as const, categoryId: expenseCategories[1].id, subCategoryId: expenseSubCategories[2].id,
    vendorId: null, siteId: sites[0].id, receiverEmployeeId: employees[2].id, paymentByEmployeeId: employees[1].id,
    capexOpex: 'opex' as const, source: 'manual' as const, ...base,
  },
  {
    id: 'csh_abd_work_expense', date: '2026-05-15', title: 'Aurangabad Zone 1 site work expense', entryType: 'debit' as const,
    amount: 800, flowType: 'expense' as const, categoryId: expenseCategories[0].id, subCategoryId: expenseSubCategories[0].id,
    vendorId: vendors[0].id, siteId: sites[0].id, receiverEmployeeId: employees[2].id, paymentByEmployeeId: employees[1].id,
    capexOpex: 'opex' as const, source: 'manual' as const, createdAt: '2026-05-15T00:00:00.000Z',
  },
  {
    id: 'csh_abd_salary', date: '2026-06-05', title: 'Aurangabad Zone 1 staff salary', entryType: 'debit' as const,
    amount: 500, flowType: 'expense' as const, categoryId: expenseCategories[1].id, subCategoryId: expenseSubCategories[2].id,
    vendorId: null, siteId: sites[0].id, receiverEmployeeId: employees[2].id, paymentByEmployeeId: employees[1].id,
    capexOpex: 'opex' as const, source: 'manual' as const, createdAt: '2026-06-05T00:00:00.000Z',
  },
]

const today = new Date().toISOString().slice(0, 10)

const outwardMath1 = computeBill({ netAmount: 250000, gstPercent: 18, commissionPercent: 2, tdsPercent: 0 })
const outwardMath2 = computeBill({ netAmount: 85000, gstPercent: 18, commissionPercent: 0, tdsPercent: 2 })
const outwardMath3 = computeBill({ netAmount: 120000, gstPercent: 18, commissionPercent: 3, tdsPercent: 0 })
const outwardMath4 = computeBill({ netAmount: 60000, gstPercent: 12, commissionPercent: 0, tdsPercent: 0 })

const bills: Collections['bills'] = [
  {
    id: sid('bill'), direction: 'inward', date: '2026-01-09', billNumber: 'INW-1001', reference: 'REF-A1',
    vendorId: vendors[2].id, siteId: sites[0].id, itemId: items[0].id,
    netAmount: 100000, gstPercent: 18, gstAmount: 18000, totalAmount: 118000,
    commissionPercent: 4, commissionAmount: 4000, tdsPercent: 0, tdsAmount: 0,
    billKind: 'purchase', initialDueAmount: 96000, remainingAmount: 76000, status: 'partial',
    ...base,
  },
  {
    id: 'bill_out_001', direction: 'outward', date: today, billNumber: 'OUT-1001', reference: 'REF-O1',
    vendorId: vendors[0].id, siteId: sites[3].id, itemId: items[1].id,
    netAmount: 250000, gstPercent: 18, gstAmount: outwardMath1.gstAmount, totalAmount: outwardMath1.totalAmount,
    commissionPercent: 2, commissionAmount: outwardMath1.commissionAmount, tdsPercent: 0, tdsAmount: 0,
    billKind: 'purchase', initialDueAmount: outwardMath1.initialDueAmount, remainingAmount: 50000, status: 'partial',
    notes: 'Steel supply — Latur camp (partially paid)',
    createdAt: `${today}T00:00:00.000Z`,
  },
  {
    id: 'bill_out_002', direction: 'outward', date: '2026-02-15', billNumber: 'OUT-1002', reference: 'REF-O2',
    vendorId: vendors[1].id, siteId: sites[2].id, itemId: items[2].id,
    netAmount: 85000, gstPercent: 18, gstAmount: outwardMath2.gstAmount, totalAmount: outwardMath2.totalAmount,
    commissionPercent: 0, commissionAmount: outwardMath2.commissionAmount, tdsPercent: 2, tdsAmount: outwardMath2.tdsAmount,
    billKind: 'service', initialDueAmount: outwardMath2.initialDueAmount, remainingAmount: outwardMath2.initialDueAmount, status: 'open',
    notes: 'Electrical work — Jalna pipeline (open payable)',
    createdAt: '2026-02-15T00:00:00.000Z',
  },
  {
    id: 'bill_out_003', direction: 'outward', date: '2026-01-20', billNumber: 'OUT-1003', reference: 'REF-O3',
    vendorId: vendors[2].id, siteId: sites[0].id, itemId: items[0].id,
    netAmount: 120000, gstPercent: 18, gstAmount: outwardMath3.gstAmount, totalAmount: outwardMath3.totalAmount,
    commissionPercent: 3, commissionAmount: outwardMath3.commissionAmount, tdsPercent: 0, tdsAmount: 0,
    billKind: 'purchase', initialDueAmount: outwardMath3.initialDueAmount, remainingAmount: 0, status: 'closed',
    notes: 'Cement purchase — Aurangabad (fully settled)',
    createdAt: '2026-01-20T00:00:00.000Z',
  },
  {
    id: 'bill_out_004', direction: 'outward', date: '2026-03-10', billNumber: 'OUT-1004', reference: 'REF-O4',
    vendorId: vendors[0].id, siteId: sites[1].id, itemId: items[1].id,
    netAmount: 60000, gstPercent: 12, gstAmount: outwardMath4.gstAmount, totalAmount: outwardMath4.totalAmount,
    commissionPercent: 0, commissionAmount: outwardMath4.commissionAmount, tdsPercent: 0, tdsAmount: 0,
    billKind: 'purchase', initialDueAmount: outwardMath4.initialDueAmount, remainingAmount: 25000, status: 'partial',
    notes: 'Steel rods — Beed cluster (one payment made)',
    createdAt: '2026-03-10T00:00:00.000Z',
  },
]

const billSettlements: Collections['billSettlements'] = [
  {
    id: sid('set'), billId: bills[0].id, date: '2026-01-11', title: 'First cash received back',
    amount: 20000, mode: 'cash', bankId: null, notes: 'Took cash from shop and handed over',
    linkedCashEntryId: null, linkedBankEntryId: null, ...base,
  },
  {
    id: 'set_out_1', billId: bills[1].id, date: today, title: 'First payment — bank transfer',
    amount: 145000, mode: 'bank', bankId: banks[0].id, notes: 'Partial payment against OUT-1001',
    linkedCashEntryId: null, linkedBankEntryId: null, createdAt: `${today}T08:00:00.000Z`,
  },
  {
    id: 'set_out_2', billId: bills[1].id, date: today, title: 'Second payment — cash',
    amount: 50000, mode: 'cash', bankId: null, notes: 'Cash payment against OUT-1001',
    linkedCashEntryId: null, linkedBankEntryId: null, createdAt: `${today}T10:00:00.000Z`,
  },
  {
    id: 'set_out_3', billId: bills[3].id, date: '2026-01-25', title: 'Full payment — bank transfer',
    amount: outwardMath3.initialDueAmount, mode: 'bank', bankId: banks[0].id, notes: 'Cleared OUT-1003 payable',
    linkedCashEntryId: null, linkedBankEntryId: null, createdAt: '2026-01-25T11:00:00.000Z',
  },
  {
    id: 'set_out_4', billId: bills[4].id, date: '2026-03-18', title: 'First payment — cash',
    amount: 35000, mode: 'cash', bankId: null, notes: 'Partial payment against OUT-1004',
    linkedCashEntryId: null, linkedBankEntryId: null, createdAt: '2026-03-18T14:00:00.000Z',
  },
]

// ---- Investors -------------------------------------------------------------

const investors: Collections['investors'] = [
  {
    id: sid('inv'), name: 'Rajesh Deshmukh', phone: '9876543210', email: 'rajesh.deshmukh@email.com',
    status: 'active', ...base,
  },
  {
    id: sid('inv'), name: 'Priya Sharma', phone: '9876543211', email: 'priya.sharma@email.com',
    status: 'active', ...base,
  },
  {
    id: sid('inv'), name: 'Amit Kulkarni', phone: '9876543212', email: 'amit.kulkarni@email.com',
    status: 'active', ...base,
  },
  {
    id: sid('inv'), name: 'Sneha Patil', phone: '9876543213', email: 'sneha.patil@email.com',
    status: 'active', ...base,
  },
]

const investments: Collections['investments'] = [
  // Active — partial payments, pending remaining
  {
    id: sid('invst'), investorId: investors[0].id, investmentAmount: 100000,
    tentativeDealPercent: 18,
    fundingMode: 'bank', bankId: banks[0].id,
    givenAmount: 75000, pendingAmount: 25000, profitAmount: 0, profitPercent: 0,
    status: 'active', notes: 'First round — Aurangabad corridor', date: '2026-01-15', ...base,
  },
  // Completed — fully repaid, no profit yet
  {
    id: sid('invst'), investorId: investors[1].id, investmentAmount: 250000,
    tentativeDealPercent: 15,
    fundingMode: 'bank', bankId: banks[1].id,
    givenAmount: 250000, pendingAmount: 0, profitAmount: 0, profitPercent: 0,
    status: 'completed', notes: 'Beed pipeline investment', date: '2026-01-08', ...base,
  },
  // Profit running — principal cleared + overflow profit
  {
    id: sid('invst'), investorId: investors[2].id, investmentAmount: 100000,
    tentativeDealPercent: 20,
    fundingMode: 'cash', bankId: null,
    givenAmount: 100000, pendingAmount: 0, profitAmount: 35000, profitPercent: 35,
    status: 'profit_running', notes: 'Jalna site partnership', date: '2025-12-01', ...base,
  },
  // Active — partial payments (Sneha / invst_061 in seed)
  {
    id: sid('invst'), investorId: investors[3].id, investmentAmount: 50000,
    tentativeDealPercent: 12,
    fundingMode: 'cash', bankId: null,
    givenAmount: 35000, pendingAmount: 15000, profitAmount: 0, profitPercent: 0,
    status: 'active', notes: 'Latur camp seed capital', date: today, ...base,
  },
]

const investmentTransactions: Collections['investmentTransactions'] = [
  // Investment 0 (Rajesh 1L) — two partial payments
  {
    id: sid('invtx'), investmentId: investments[0].id, date: '2026-01-20', amount: 40000,
    paymentMode: 'bank', bankId: banks[0].id,
    remarks: 'First installment — bank transfer',
    runningGivenAmount: 40000, runningPendingAmount: 60000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-01-20T09:00:00.000Z',
  },
  {
    id: sid('invtx'), investmentId: investments[0].id, date: '2026-02-05', amount: 35000,
    paymentMode: 'bank', bankId: banks[0].id,
    remarks: 'Second installment',
    runningGivenAmount: 75000, runningPendingAmount: 25000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-02-05T11:30:00.000Z',
  },
  // Investment 1 (Priya 2.5L) — exact clear
  {
    id: sid('invtx'), investmentId: investments[1].id, date: '2026-01-25', amount: 100000,
    paymentMode: 'bank', bankId: banks[1].id,
    remarks: 'Initial payout',
    runningGivenAmount: 100000, runningPendingAmount: 150000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-01-25T10:00:00.000Z',
  },
  {
    id: sid('invtx'), investmentId: investments[1].id, date: '2026-02-10', amount: 150000,
    paymentMode: 'bank', bankId: banks[1].id,
    remarks: 'Final repayment — principal cleared',
    runningGivenAmount: 250000, runningPendingAmount: 0, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-02-10T14:15:00.000Z',
  },
  // Investment 2 (Amit 1L) — overpay into profit
  {
    id: sid('invtx'), investmentId: investments[2].id, date: '2025-12-10', amount: 40000,
    paymentMode: 'cash', bankId: null,
    remarks: 'Partial repayment',
    runningGivenAmount: 40000, runningPendingAmount: 60000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2025-12-10T08:00:00.000Z',
  },
  {
    id: sid('invtx'), investmentId: investments[2].id, date: '2026-01-05', amount: 80000,
    paymentMode: 'cash', bankId: null,
    remarks: 'Large payout — overflow becomes profit',
    runningGivenAmount: 100000, runningPendingAmount: 0, runningProfitAmount: 20000,
    createdBy: 'Admin', createdAt: '2026-01-05T16:00:00.000Z',
  },
  {
    id: sid('invtx'), investmentId: investments[2].id, date: '2026-01-28', amount: 15000,
    paymentMode: 'cash', bankId: null,
    remarks: 'Profit distribution installment',
    runningGivenAmount: 100000, runningPendingAmount: 0, runningProfitAmount: 35000,
    createdBy: 'Admin', createdAt: '2026-01-28T12:00:00.000Z',
  },
  // Investment 3 (Sneha 50k) — two partial payments
  {
    id: sid('invtx'), investmentId: investments[3].id, date: '2026-07-08', amount: 20000,
    paymentMode: 'cash', bankId: null,
    remarks: 'First installment — cash',
    runningGivenAmount: 20000, runningPendingAmount: 30000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-07-08T10:00:00.000Z',
  },
  {
    id: sid('invtx'), investmentId: investments[3].id, date: '2026-07-12', amount: 15000,
    paymentMode: 'bank', bankId: banks[0].id,
    remarks: 'Second installment — bank transfer',
    runningGivenAmount: 35000, runningPendingAmount: 15000, runningProfitAmount: 0,
    createdBy: 'Admin', createdAt: '2026-07-12T15:30:00.000Z',
  },
]

const loans: Collections['loans'] = [
  {
    id: sid('loan'), loanType: 'taken', loanSource: 'bank', bankId: banks[0].id, partyId: null,
    date: '2026-04-01', referenceNo: 'LN-001', title: 'CC limit draw — HDFC Aurangabad',
    amount: 150000, description: 'Working capital CC draw', remarks: 'Annual CC facility',
    paymentMode: 'bank', fundingBankId: banks[0].id,
    linkedCashEntryId: null, linkedBankEntryId: 'bnk_loan_taken_hdfc',
    status: 'active', ...base,
  },
  {
    id: sid('loan'), loanType: 'taken', loanSource: 'party', bankId: null, partyId: vendors[0].id,
    date: '2026-04-10', referenceNo: 'LN-002', title: 'Loan from Shivaji Constructions',
    amount: 80000, description: 'Short-term party loan', remarks: '',
    paymentMode: 'bank', fundingBankId: banks[1].id,
    linkedCashEntryId: null, linkedBankEntryId: 'bnk_loan_taken_party',
    status: 'active', ...base,
  },
  {
    id: sid('loan'), loanType: 'given', loanSource: null, bankId: null, partyId: vendors[1].id,
    date: '2026-05-05', referenceNo: 'LN-003', title: 'Advance to Bharat Electricals',
    amount: 45000, description: 'Contractor advance', remarks: 'Recover from next bill',
    paymentMode: 'bank', fundingBankId: banks[2].id,
    linkedCashEntryId: null, linkedBankEntryId: 'bnk_loan_given',
    status: 'active', ...base,
  },
]

export function seedDB(): Collections {
  const districtRows = [
    'Aurangabad', 'Beed', 'Jalna', 'Latur', 'Osmanabad', 'Nanded', 'Parbhani', 'Hingoli',
    'Ahmednagar', 'Nashik', 'Dhule', 'Jalgaon', 'Buldhana', 'Akola', 'Amravati', 'Solapur',
    'Pune', 'Nagpur',
  ].map((name, i) => ({
    id: `district_seed_${i + 1}`,
    name,
    status: 'active' as const,
    createdAt: now,
  }))

  const categories = [
    { id: sid('cat'), name: 'General', status: 'active' as const, ...base },
  ]

  const subCategories = [
    { id: sid('subcat'), name: 'Default', categoryId: categories[0].id, status: 'active' as const, ...base },
  ]

  const agencies = [
    { id: sid('agency'), name: 'HQ Agency', districtId: districtRows[0].id, districtName: districtRows[0].name, status: 'active' as const, ...base },
  ]

  const roles = [
    { id: sid('role'), code: 'admin', name: 'Administrator', isSystem: true, isActive: true, ...base },
    { id: sid('role'), code: 'user', name: 'User', isSystem: true, isActive: true, ...base },
  ]

  return {
    banks,
    districts: districtRows,
    categories,
    subCategories,
    agencies,
    roles,
    incomeCategories,
    incomeSubCategories,
    expenseCategories,
    expenseSubCategories,
    sites,
    secondarySites: [],
    employeeCategories,
    employees,
    vendorCategories,
    vendors,
    items,
    bankEntries,
    cashEntries,
    bills,
    billSettlements,
    investors,
    investments,
    investmentTransactions,
    loans,
    users,
  }
}
