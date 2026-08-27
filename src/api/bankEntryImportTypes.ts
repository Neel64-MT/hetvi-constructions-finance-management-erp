export type BankEntryImportJobStatus =
  | 'queued'
  | 'processing'
  | 'needs_bank_mapping'
  | 'needs_master_mapping'
  | 'needs_category_mapping'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'cancelled'

export type BankEntryImportRowStatus = 'success' | 'skipped' | 'failed'

export interface BankEntryImportRowDto {
  id: string
  excelRow: number
  status: BankEntryImportRowStatus
  reason: string | null
  field: string | null
  createdEntryId: string | null
  raw: unknown
  createdAt: string
}

export interface UnresolvedBankAlias {
  alias: string
  rowCount: number
  sampleRows: number[]
}

export interface UnresolvedVendorAlias {
  alias: string
  rowCount: number
  sampleRows: number[]
}

export type UnresolvedSecondarySiteAlias = UnresolvedVendorAlias

export interface UnresolvedCategoryAlias {
  alias: string
  rowCount: number
  sampleRows: number[]
}

export interface UnresolvedSubCategoryAlias {
  particularAlias: string
  alias: string
  categoryId?: string
  rowCount: number
  sampleRows: number[]
}

export interface ResolveCategoryMapping {
  alias: string
  categoryId: string
}

export interface ResolveSubCategoryMapping {
  particularAlias: string
  alias: string
  categoryId: string
  subCategoryId: string
}

export interface BankEntryImportJobDto {
  jobId: string
  resource: string
  status: BankEntryImportJobStatus
  percent: number
  processedRows: number
  totalRows: number
  successCount: number
  failedCount: number
  skippedCount: number
  message?: string
  errorSummary?: string
  /** Optional — banks come from Sheet1 Bank Type column, not upload. */
  bankId?: string | null
  bankName?: string
  fileName: string
  file?: { id: string; originalName: string }
  logFileId?: string | null
  unresolvedBanks?: UnresolvedBankAlias[]
  startedAt?: string | null
  completedAt?: string | null
  createdAt: string
  canCancel: boolean
  canRetry: boolean
  canResume: boolean
  needsBankMapping: boolean
  needsVendorMapping: boolean
  needsCategoryMapping: boolean
  unresolvedVendors?: UnresolvedVendorAlias[]
  unresolvedSecondarySites?: UnresolvedSecondarySiteAlias[]
  unresolvedInvestors?: UnresolvedVendorAlias[]
  unresolvedCategories?: UnresolvedCategoryAlias[]
  unresolvedSubCategories?: UnresolvedSubCategoryAlias[]
  errorReportAvailable: boolean
}

export interface UnresolvedBanksResponse {
  jobId: string
  status: BankEntryImportJobStatus
  unresolvedBanks: UnresolvedBankAlias[]
}

export interface ResolveBankMapping {
  alias: string
  bankId: string
}

export interface ListBankEntryImportJobsParams {
  page?: number
  limit?: number
  status?: string
}

export interface ListBankEntryImportRowsParams {
  page?: number
  limit?: number
  status?: BankEntryImportRowStatus
}

export type BankEntryImportRetryMode = 'failed_only' | 'full'

/** Job is in flight or waiting on user bank mapping — block new uploads. */
export const BANK_ENTRY_IMPORT_ACTIVE_STATUSES: BankEntryImportJobStatus[] = [
  'queued',
  'processing',
  'needs_bank_mapping',
  'needs_master_mapping',
  'needs_category_mapping',
]

export const BANK_ENTRY_IMPORT_TERMINAL_STATUSES: BankEntryImportJobStatus[] = [
  'completed',
  'partial',
  'failed',
  'cancelled',
]
