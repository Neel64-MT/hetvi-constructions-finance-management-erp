export type BillImportJobStatus =
  | 'queued'
  | 'processing'
  | 'needs_master_mapping'
  | 'completed'
  | 'partial'
  | 'failed'
  | 'cancelled'

export type BillImportRowStatus = 'success' | 'skipped' | 'failed'

export interface UnresolvedAgencyAlias {
  alias: string
  rowCount: number
  sampleRows: number[]
}

export interface UnresolvedAgenciesBundle {
  agencies: UnresolvedAgencyAlias[]
  sites?: UnresolvedAgencyAlias[]
}

export interface BillImportRowDto {
  id: string
  excelRow: number
  status: BillImportRowStatus
  reason: string | null
  field: string | null
  createdEntryId: string | null
  raw: unknown
  createdAt: string
}

export interface BillImportJobDto {
  jobId: string
  resource: string
  status: BillImportJobStatus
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
  unresolvedMasters?: UnresolvedAgenciesBundle
  unresolvedAgencies?: UnresolvedAgencyAlias[]
  startedAt?: string | null
  completedAt?: string | null
  createdAt: string
  canCancel: boolean
  canRetry: boolean
  canResume?: boolean
  needsMasterMapping?: boolean
  errorReportAvailable: boolean
}

export interface UnresolvedAgenciesResponse {
  jobId: string
  status: BillImportJobStatus
  unresolvedMasters: UnresolvedAgenciesBundle
}

export interface ResolveAgencyMappings {
  vendorMappings?: { alias: string; vendorId: string }[]
  siteMappings?: { alias: string; siteId: string }[]
}

export interface ListBillImportJobsParams {
  page?: number
  limit?: number
  status?: string
}

export interface ListBillImportRowsParams {
  page?: number
  limit?: number
  status?: BillImportRowStatus
}

export type BillImportRetryMode = 'failed_only' | 'full'

export const BILL_IMPORT_ACTIVE_STATUSES: BillImportJobStatus[] = [
  'queued',
  'processing',
  'needs_master_mapping',
]

export const BILL_IMPORT_TERMINAL_STATUSES: BillImportJobStatus[] = [
  'completed',
  'partial',
  'failed',
  'cancelled',
]

export const BILL_IMPORT_ACTIVE_STATUS_QUERY = 'queued,processing,needs_master_mapping'

export function countUnresolvedAgencies(bundle?: UnresolvedAgenciesBundle): number {
  if (!bundle) return 0
  return (bundle.agencies?.length ?? 0) + (bundle.sites?.length ?? 0)
}
