export type CashEntryImportJobStatus =
  | 'queued'
  | 'processing'
  | 'needs_master_mapping'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'cancelled'

export type CashEntryImportRowStatus = 'success' | 'skipped' | 'failed'

export interface UnresolvedMasterAlias {
  alias: string
  rowCount: number
  sampleRows: number[]
}

export interface UnresolvedMastersBundle {
  sites: UnresolvedMasterAlias[]
  secondarySites: UnresolvedMasterAlias[]
  vendors: UnresolvedMasterAlias[]
  employees: UnresolvedMasterAlias[]
  investors?: UnresolvedMasterAlias[]
}

export interface CashEntryImportRowDto {
  id: string
  excelRow: number
  status: CashEntryImportRowStatus
  reason: string | null
  field: string | null
  createdEntryId: string | null
  raw: unknown
  createdAt: string
}

export interface CashEntryImportJobDto {
  jobId: string
  resource: string
  status: CashEntryImportJobStatus
  percent: number
  processedRows: number
  totalRows: number
  successCount: number
  failedCount: number
  skippedCount: number
  message?: string
  errorSummary?: string
  fileName: string
  file?: { id: string; originalName: string }
  logFileId?: string | null
  unresolvedMasters?: UnresolvedMastersBundle
  startedAt?: string | null
  completedAt?: string | null
  createdAt: string
  canCancel: boolean
  canRetry: boolean
  canResume?: boolean
  needsMasterMapping?: boolean
  errorReportAvailable: boolean
}

export interface UnresolvedMastersResponse {
  jobId: string
  status: CashEntryImportJobStatus
  unresolvedMasters: UnresolvedMastersBundle
}

export interface ResolveMasterMappings {
  siteMappings?: { alias: string; siteId: string }[]
  secondarySiteMappings?: { alias: string; secondarySiteId: string }[]
  vendorMappings?: { alias: string; vendorId: string }[]
  employeeMappings?: { alias: string; employeeId: string }[]
  investorMappings?: { alias: string; investorId: string }[]
}

export interface ListCashEntryImportJobsParams {
  page?: number
  limit?: number
  status?: string
}

export interface ListCashEntryImportRowsParams {
  page?: number
  limit?: number
  status?: CashEntryImportRowStatus
}

export type CashEntryImportRetryMode = 'failed_only' | 'full'

/** Job is in flight or waiting on master mapping — block new uploads. */
export const CASH_ENTRY_IMPORT_ACTIVE_STATUSES: CashEntryImportJobStatus[] = [
  'queued',
  'processing',
  'needs_master_mapping',
]

export const CASH_ENTRY_IMPORT_TERMINAL_STATUSES: CashEntryImportJobStatus[] = [
  'completed',
  'partial',
  'failed',
  'cancelled',
]

export const CASH_IMPORT_ACTIVE_STATUS_QUERY = 'queued,processing,needs_master_mapping'

export function countUnresolvedMasters(bundle?: UnresolvedMastersBundle): number {
  if (!bundle) return 0
  return (
    bundle.sites.length +
    bundle.secondarySites.length +
    bundle.vendors.length +
    bundle.employees.length +
    (bundle.investors?.length ?? 0)
  )
}
