import type { CashEntryImportJobStatus, UnresolvedMastersBundle } from '../api/cashEntryImportTypes'
import {
  CASH_ENTRY_IMPORT_ACTIVE_STATUSES,
  CASH_ENTRY_IMPORT_TERMINAL_STATUSES,
  countUnresolvedMasters,
} from '../api/cashEntryImportTypes'
import { sanitizeImportErrorMessage } from './apiErrors'

export const CASH_IMPORT_JOB_STORAGE_KEY = 'finerp_cash_import_job_v1'

export const CASH_IMPORT_POLL_FAST_MS = 2_000
export const CASH_IMPORT_POLL_SLOW_MS = 5_000
export const CASH_IMPORT_POLL_MAPPING_MS = 15_000
export const CASH_IMPORT_POLL_BACKOFF_AFTER_MS = 30_000
export const CASH_IMPORT_AUTO_DISMISS_MS = 8_000

export function isCashImportJobActive(status: CashEntryImportJobStatus): boolean {
  return (CASH_ENTRY_IMPORT_ACTIVE_STATUSES as string[]).includes(status)
}

export function isCashImportJobTerminal(status: CashEntryImportJobStatus): boolean {
  return (CASH_ENTRY_IMPORT_TERMINAL_STATUSES as string[]).includes(status)
}

export function isCashImportNeedsMapping(status: CashEntryImportJobStatus): boolean {
  return status === 'needs_master_mapping'
}

/** Poll while queued/processing; slower while paused on master mapping. */
export function cashImportPollIntervalMs(
  trackingStartedAt: number,
  status?: CashEntryImportJobStatus,
  now = Date.now(),
): number {
  if (status === 'needs_master_mapping') return CASH_IMPORT_POLL_MAPPING_MS
  return now - trackingStartedAt >= CASH_IMPORT_POLL_BACKOFF_AFTER_MS
    ? CASH_IMPORT_POLL_SLOW_MS
    : CASH_IMPORT_POLL_FAST_MS
}

export function readStoredCashImportJobId(): string | null {
  try {
    const raw = localStorage.getItem(CASH_IMPORT_JOB_STORAGE_KEY)
    if (!raw) return null
    const trimmed = raw.trim()
    return trimmed || null
  } catch {
    return null
  }
}

export function writeStoredCashImportJobId(jobId: string | null): void {
  try {
    if (!jobId) localStorage.removeItem(CASH_IMPORT_JOB_STORAGE_KEY)
    else localStorage.setItem(CASH_IMPORT_JOB_STORAGE_KEY, jobId)
  } catch {
    /* ignore */
  }
}

export function cashImportStatusLabel(status: CashEntryImportJobStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'processing':
      return 'Processing'
    case 'needs_master_mapping':
      return 'Needs master mapping'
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

export function cashImportToastKind(
  status: CashEntryImportJobStatus,
): 'success' | 'warning' | 'error' | 'info' {
  if (status === 'completed') return 'success'
  if (status === 'partial' || status === 'cancelled' || status === 'needs_master_mapping') return 'warning'
  if (status === 'failed') return 'error'
  return 'info'
}

export function cashImportSummaryMessage(job: {
  status: CashEntryImportJobStatus
  successCount: number
  skippedCount: number
  failedCount: number
  message?: string
  errorSummary?: string
  unresolvedMasters?: UnresolvedMastersBundle
}): string {
  const base = `${job.successCount} imported, ${job.skippedCount} skipped, ${job.failedCount} failed`
  if (job.status === 'needs_master_mapping') {
    const n = countUnresolvedMasters(job.unresolvedMasters)
    return n > 0
      ? `Map ${n} Site/Vendor/Employee value(s) to continue import`
      : 'Master mapping required — map aliases then resume'
  }
  if (job.status === 'completed') return `Cash import completed — ${base}`
  if (job.status === 'partial') return `Cash import finished with errors — ${base}`
  if (job.status === 'cancelled') return `Cash import cancelled — ${base}`
  if (job.status === 'failed') {
    const detail = sanitizeImportErrorMessage(
      job.errorSummary || job.message,
      'Cash import could not be completed. Download the import log for row-level details.',
    )
    return `Cash import failed — ${detail} (${base})`
  }
  return base
}

