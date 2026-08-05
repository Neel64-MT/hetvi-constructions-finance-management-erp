import type { BillImportJobStatus, UnresolvedAgenciesBundle } from '../api/billImportTypes'
import {
  BILL_IMPORT_ACTIVE_STATUSES,
  BILL_IMPORT_TERMINAL_STATUSES,
  countUnresolvedAgencies,
} from '../api/billImportTypes'
import { sanitizeImportErrorMessage } from './apiErrors'

export const BILL_IMPORT_JOB_STORAGE_KEY = 'finerp_bill_import_job_v1'

export const BILL_IMPORT_POLL_FAST_MS = 2_000
export const BILL_IMPORT_POLL_SLOW_MS = 5_000
export const BILL_IMPORT_POLL_MAPPING_MS = 15_000
export const BILL_IMPORT_POLL_BACKOFF_AFTER_MS = 30_000
export const BILL_IMPORT_AUTO_DISMISS_MS = 8_000

export function isBillImportJobActive(status: BillImportJobStatus): boolean {
  return (BILL_IMPORT_ACTIVE_STATUSES as string[]).includes(status)
}

export function isBillImportJobTerminal(status: BillImportJobStatus): boolean {
  return (BILL_IMPORT_TERMINAL_STATUSES as string[]).includes(status)
}

export function isBillImportNeedsMapping(status: BillImportJobStatus): boolean {
  return status === 'needs_master_mapping'
}

export function billImportPollIntervalMs(
  trackingStartedAt: number,
  status?: BillImportJobStatus,
  now = Date.now(),
): number {
  if (status === 'needs_master_mapping') return BILL_IMPORT_POLL_MAPPING_MS
  return now - trackingStartedAt >= BILL_IMPORT_POLL_BACKOFF_AFTER_MS
    ? BILL_IMPORT_POLL_SLOW_MS
    : BILL_IMPORT_POLL_FAST_MS
}

export function readStoredBillImportJobId(): string | null {
  try {
    const raw = localStorage.getItem(BILL_IMPORT_JOB_STORAGE_KEY)
    if (!raw) return null
    const trimmed = raw.trim()
    return trimmed || null
  } catch {
    return null
  }
}

export function writeStoredBillImportJobId(jobId: string | null): void {
  try {
    if (!jobId) localStorage.removeItem(BILL_IMPORT_JOB_STORAGE_KEY)
    else localStorage.setItem(BILL_IMPORT_JOB_STORAGE_KEY, jobId)
  } catch {
    /* ignore */
  }
}

export function billImportStatusLabel(status: BillImportJobStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'processing':
      return 'Processing'
    case 'needs_master_mapping':
      return 'Needs mapping'
    case 'completed':
      return 'Completed'
    case 'partial':
      return 'Completed with errors'
    case 'failed':
      return 'Failed'
    case 'cancelled':
      return 'Cancelled'
    default:
      return status
  }
}

export function billImportToastKind(
  status: BillImportJobStatus,
): 'success' | 'warning' | 'error' | 'info' {
  if (status === 'completed') return 'success'
  if (status === 'partial' || status === 'cancelled' || status === 'needs_master_mapping') return 'warning'
  if (status === 'failed') return 'error'
  return 'info'
}

export function billImportSummaryMessage(job: {
  status: BillImportJobStatus
  successCount: number
  skippedCount: number
  failedCount: number
  message?: string
  errorSummary?: string
  unresolvedMasters?: UnresolvedAgenciesBundle
}): string {
  const base = `${job.successCount} imported, ${job.skippedCount} skipped, ${job.failedCount} failed`
  if (job.status === 'needs_master_mapping') {
    const n = countUnresolvedAgencies(job.unresolvedMasters)
    return n > 0
      ? `Map ${n} party/site name(s) to continue import`
      : 'Party/site mapping required — map aliases then resume'
  }
  if (job.status === 'completed') return `Bill import completed — ${base}`
  if (job.status === 'partial') return `Bill import finished with errors — ${base}`
  if (job.status === 'cancelled') return `Bill import cancelled — ${base}`
  if (job.status === 'failed') {
    const detail = sanitizeImportErrorMessage(
      job.errorSummary || job.message,
      'Bill import could not be completed. Download the import log for row-level details.',
    )
    return `Bill import failed — ${detail} (${base})`
  }
  return base
}
