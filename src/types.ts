// ============================================================================
// ERP Finance System — Data Model (types)
// Mirrors Section 10 of ERP_COMPLETE_PLAN.md
// ============================================================================

export type ID = string
export type Status = 'active' | 'inactive'
export type EntryType = 'credit' | 'debit'
export type PaymentMode = 'cash' | 'bank'
export type CapexOpex = 'capex' | 'opex' | 'other'
export type FlowType = 'income' | 'expense'
export type BillDirection = 'inward' | 'outward'
export type BillKind = 'purchase' | 'service'
export type CommissionBase = 'net' | 'total'
export type BillStatus = 'open' | 'partial' | 'closed'
export type SettlementMode = 'cash' | 'bank'
/** Distinguishes hand-entered rows from ones auto-created by a bill settlement or loan. */
export type EntrySource = 'manual' | 'bill' | 'loan' | 'investment' | 'transfer' | 'refund' | 'import'

export interface BaseRow {
  id: ID
  createdAt: string
}

// ---- Masters --------------------------------------------------------------

export interface Bank extends BaseRow {
  name: string
  accountName?: string
  accountNumber: string
  ifsc: string
  branchAddress: string
  openingBalance: number
  /** Credit card / CC limit; optional, defaults to 0. */
  ccLimit?: number
  status: Status
  notes?: string
}

export interface Partner extends BaseRow {
  name: string
  contactPerson?: string | null
  mobile?: string | null
  email?: string | null
  gstNumber?: string | null
  panNumber?: string | null
  address?: string | null
  city?: string | null
  state?: string | null
  pincode?: string | null
  notes?: string | null
  status: Status
  updatedAt?: string
}

export interface ExpenseCategory extends BaseRow {
  name: string
  description?: string
  status: Status
}

export interface ExpenseSubCategory extends BaseRow {
  name: string
  categoryId: ID // FK -> ExpenseCategory
  description?: string
  status: Status
}

export interface Site extends BaseRow {
  name: string
  parentSiteId?: string | null
  district?: string
  notes?: string
  status: Status
}

export interface SecondarySite extends BaseRow {
  name: string
  siteId: ID
  status: Status
}

export interface EmployeeCategory extends BaseRow {
  name: string
  status: Status
}

export interface Employee extends BaseRow {
  name: string
  categoryId: ID // FK -> EmployeeCategory
  phone?: string
  notes?: string
  status: Status
}

export interface VendorCategory extends BaseRow {
  name: string
  status: Status
}

/** Vendor / Contractor — intentionally has NO site FK (Section 4.8). */
export interface Vendor extends BaseRow {
  name: string
  categoryId: ID // FK -> VendorCategory
  phone?: string
  notes?: string
  status: Status
}

export interface Item extends BaseRow {
  name: string
  unit?: string
  notes?: string
  status: Status
}

/** Phase 2 unified masters (API-backed). */
export interface District extends BaseRow {
  name: string
  status: Status
  updatedAt?: string
}

export interface Category extends BaseRow {
  name: string
  status: Status
  updatedAt?: string
}

export interface SubCategory extends BaseRow {
  name: string
  categoryId: ID
  categoryName?: string
  status: Status
  updatedAt?: string
}

export interface Agency extends BaseRow {
  name: string
  districtId?: ID | null
  districtName?: string | null
  status: Status
  updatedAt?: string
}

export interface Role extends BaseRow {
  code: string
  name: string
  description?: string
  isSystem: boolean
  isActive: boolean
  updatedAt?: string
}

export interface RoleDetail extends Role {
  permissionIds: string[]
}

/** Admin user list/detail from API (no password). */
export interface AdminUser extends BaseRow {
  name: string
  email: string
  phone?: string
  isActive: boolean
  roleId: string
  roleCode: string
  roles: string[]
  displayRole: string
  districtId?: string
  districtName?: string
  agencyId?: string
  agencyName?: string
  updatedAt?: string
  lastLoginAt?: string
}

// ---- Transactions ---------------------------------------------------------

export interface BankEntry extends BaseRow {
  date: string
  title: string
  entryType: EntryType
  amount: number
  paymentMode: PaymentMode
  bankId?: ID | null // required when paymentMode === 'bank'
  capexOpex: CapexOpex
  flowType: FlowType
  categoryId?: ID | null
  subCategoryId?: ID | null
  /** Multiple expense sub categories (API mode). */
  subCategoryIds?: ID[]
  vendorId?: ID | null
  siteId?: ID | null
  /** Secondary / reference site (import Type=Secondary / Site matching secondary). */
  refSiteId?: ID | null
  paymentByEmployeeId?: ID | null
  paidByEmployeeId?: ID | null
  reference?: string
  notes?: string
  source: EntrySource
  refundApply: boolean
  billId?: ID | null // set when source === 'bill'
  transferId?: ID | null
  refundOfEntryId?: ID | null
}

export interface CashEntry extends BaseRow {
  date: string
  title: string
  entryType: EntryType
  amount: number
  flowType: FlowType
  categoryId?: ID | null
  subCategoryId?: ID | null
  /** Multiple expense sub categories (API mode). */
  subCategoryIds?: ID[]
  vendorId?: ID | null
  siteId?: ID | null
  refSiteId?: ID | null
  receiverEmployeeId?: ID | null
  paymentByEmployeeId?: ID | null
  capexOpex: CapexOpex
  notes?: string
  source: EntrySource
  refundApply: boolean
  billId?: ID | null
  transferId?: ID | null
  refundOfEntryId?: ID | null
}

// ---- Bills ----------------------------------------------------------------

export interface Bill extends BaseRow {
  direction: BillDirection
  date: string
  billNumber: string
  reference?: string
  vendorId?: ID | null
  siteId?: ID | null
  itemId?: ID | null
  netAmount: number
  gstPercent: number
  gstAmount: number
  totalAmount: number
  commissionPercent: number
  commissionAmount: number
  commissionBase: CommissionBase
  tdsPercent: number
  tdsAmount: number
  billKind: BillKind
  initialDueAmount: number // Receivable (inward) or Payable (outward)
  remainingAmount: number
  status: BillStatus
  refundApply?: boolean
  notes?: string
}

export interface BillSettlement extends BaseRow {
  billId: ID
  date: string
  title: string
  amount: number
  mode: SettlementMode
  bankId?: ID | null // required when mode === 'bank'
  notes?: string
  linkedCashEntryId?: ID | null
  linkedBankEntryId?: ID | null
}

export interface User extends BaseRow {
  email: string
  password: string // placeholder auth only — do not use in production
  name: string
  role: string // roles TBD (Section 0)
}

// ---- Investors ------------------------------------------------------------

export type InvestmentStatus = 'active' | 'completed' | 'profit_running'

export interface Investor extends BaseRow {
  name: string
  phone: string
  email?: string
  status: Status
}

export interface Investment extends BaseRow {
  investorId: ID
  investmentAmount: number
  tentativeDealPercent: number
  givenAmount: number
  pendingAmount: number
  profitAmount: number
  profitPercent: number
  status: InvestmentStatus
  /** Where investment capital is held — cash or a bank account. */
  fundingMode: SettlementMode
  bankId?: ID | null
  notes?: string
  date: string
}

export interface InvestmentTransaction extends BaseRow {
  investmentId: ID
  date: string
  amount: number
  paymentMode: SettlementMode
  bankId?: ID | null
  remarks?: string
  runningGivenAmount: number
  runningPendingAmount: number
  runningProfitAmount: number
  createdBy?: string
  linkedCashEntryId?: ID | null
  linkedBankEntryId?: ID | null
}

// ---- Loans ----------------------------------------------------------------

export type LoanType = 'taken' | 'given'
export type LoanSource = 'bank' | 'party'

export interface Loan extends BaseRow {
  loanType: LoanType
  /** Required when loanType === 'taken'. */
  loanSource?: LoanSource | null
  /** Lender bank when taken from bank. */
  bankId?: ID | null
  /** Vendor id — taken from party or loan given. */
  partyId?: ID | null
  date: string
  referenceNo?: string
  title: string
  amount: number
  description?: string
  remarks?: string
  /** Cash or bank account credited (taken) or debited (given). */
  paymentMode: SettlementMode
  fundingBankId?: ID | null
  linkedCashEntryId?: ID | null
  linkedBankEntryId?: ID | null
  status: Status
}

// ---- Settings -------------------------------------------------------------

export interface Settings {
  openingCashBalance: number
  companyName: string
}

export interface ApiSettings {
  company: {
    companyName: string
    address?: string
    gstin?: string
    openingCashBalance?: number
  }
  application: {
    appName: string
    locale: string
  }
  financialYear: {
    startMonth: number
    endMonth: number
    label?: string
  }
  preferences: {
    dateFormat: string
    currency: string
    timeZone: string
    theme: string | null
  }
}

// ---- DB shape -------------------------------------------------------------

export interface Collections {
  banks: Bank[]
  districts: District[]
  categories: Category[]
  subCategories: SubCategory[]
  agencies: Agency[]
  roles: Role[]
  partners: Partner[]
  expenseCategories: ExpenseCategory[]
  expenseSubCategories: ExpenseSubCategory[]
  sites: Site[]
  secondarySites: SecondarySite[]
  employeeCategories: EmployeeCategory[]
  employees: Employee[]
  vendorCategories: VendorCategory[]
  vendors: Vendor[]
  items: Item[]
  bankEntries: BankEntry[]
  cashEntries: CashEntry[]
  bills: Bill[]
  billSettlements: BillSettlement[]
  investors: Investor[]
  investments: Investment[]
  investmentTransactions: InvestmentTransaction[]
  loans: Loan[]
  users: User[]
}

export type CollectionName = keyof Collections
