import type { Paginated } from './types'
import type { CapexOpex, EntrySource, EntryType, FlowType } from '../types'

export type RegisterType = 'bank' | 'cash'
export type BankOperation = 'deposit' | 'withdrawal' | 'income' | 'expense'
export type CashOperation = 'income' | 'expense' | 'adjustment'

export interface LedgerEntryDto {
  id: string
  registerType: RegisterType
  date: string
  title: string
  entryType: EntryType
  amount: number
  entryClass: string
  flowType: FlowType | null
  source: EntrySource | string
  refundApply: boolean
  bankId?: string
  bankName?: string
  categoryId?: string
  categoryName?: string
  /** @deprecated Prefer subCategoryIds */
  subCategoryId?: string
  /** @deprecated Prefer subCategoryNames */
  subCategoryName?: string
  subCategoryIds?: string[]
  subCategoryNames?: string[]
  agencyId?: string
  agencyName?: string
  districtId?: string
  districtName?: string
  siteId?: string
  siteName?: string
  refSiteId?: string
  refSiteName?: string
  vendorId?: string
  vendorName?: string
  paymentByEmployeeId?: string
  paymentByEmployeeName?: string
  reference?: string
  notes?: string
  capexOpex?: CapexOpex | string
  attachmentKey?: string
  previousBalance: number
  balanceAfter: number
  transferId?: string
  refundOfEntryId?: string
  refundedTotal?: number
  remainingRefundable?: number
  isFullyRefunded?: boolean
  refundEligible?: boolean
  createdAt: string
  updatedAt: string
}

export interface FinanceListSummary {
  currentBalance?: number
  incomeTotal?: number
  expenseTotal?: number
  incomeCount?: number
  expenseCount?: number
}

export type FinanceListResult = Paginated<LedgerEntryDto> & {
  summary?: FinanceListSummary
}

export interface FinanceListParams {
  page?: number
  limit?: number
  search?: string
  fromDate?: string
  toDate?: string
  bankId?: string
  flowType?: FlowType
  entryType?: EntryType
  categoryId?: string
  subCategoryId?: string
  agencyId?: string
  districtId?: string
  siteId?: string
  refSiteId?: string
  vendorId?: string
  entryClass?: string
  capexOpex?: CapexOpex
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
  /** When set, list endpoints return FinanceCsvExportDto instead of a page. */
  export?: 'csv'
}

export interface CreateBankEntryBody {
  operation: BankOperation
  date: string
  title: string
  amount: number
  bankId: string
  categoryId?: string
  subCategoryIds?: string[]
  agencyId?: string
  districtId?: string
  vendorId?: string
  siteId?: string
  refSiteId?: string
  reference?: string
  notes?: string
  capexOpex?: CapexOpex
  refundApply?: boolean
  attachmentKey?: string
}

export type UpdateBankEntryBody = Partial<Omit<CreateBankEntryBody, 'operation'>> & {
  operation?: BankOperation
}

export interface CreateCashEntryBody {
  operation: CashOperation
  entryType?: EntryType
  date: string
  title: string
  amount: number
  categoryId?: string
  subCategoryIds?: string[]
  agencyId?: string
  districtId?: string
  siteId?: string
  refSiteId?: string
  vendorId?: string
  paymentByEmployeeId?: string
  reference?: string
  notes?: string
  capexOpex?: CapexOpex
  refundApply?: boolean
  attachmentKey?: string
}

export type UpdateCashEntryBody = Partial<Omit<CreateCashEntryBody, 'operation'>> & {
  operation?: CashOperation
}

export interface OpeningBalancesSummary {
  openingCashBalance: number
  currentCashBalance: number
  cashLedgerFromDate: string | null
  banks: {
    bankId: string
    bankName: string
    openingBalance: number
    currentBalance: number
  }[]
}
