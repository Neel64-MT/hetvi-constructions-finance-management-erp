import type { BankEntryImportJobStatus } from '../api/bankEntryImportTypes'
import {
  BANK_ENTRY_IMPORT_ACTIVE_STATUSES,
  BANK_ENTRY_IMPORT_TERMINAL_STATUSES,
} from '../api/bankEntryImportTypes'

export const BANK_IMPORT_JOB_STORAGE_KEY = 'finerp_bank_import_job_v1'
export const BANK_IMPORT_AUTO_DISMISS_MS = 3_000

export const BANK_IMPORT_POLL_FAST_MS = 2_000
export const BANK_IMPORT_POLL_SLOW_MS = 5_000
export const BANK_IMPORT_POLL_MAPPING_MS = 15_000
export const BANK_IMPORT_POLL_BACKOFF_AFTER_MS = 30_000

export function isBankImportJobActive(status: BankEntryImportJobStatus): boolean {
  return (BANK_ENTRY_IMPORT_ACTIVE_STATUSES as string[]).includes(status)
}

export function isBankImportJobTerminal(status: BankEntryImportJobStatus): boolean {
  return (BANK_ENTRY_IMPORT_TERMINAL_STATUSES as string[]).includes(status)
}

export function isBankImportNeedsMapping(status: BankEntryImportJobStatus): boolean {
  return (
    status === 'needs_bank_mapping' ||
    status === 'needs_master_mapping' ||
    status === 'needs_category_mapping'
  )
}

/** Poll interval: slow while mapping; else 2s for first 30s, then 5s. */
export function bankImportPollIntervalMs(
  trackingStartedAt: number,
  status?: BankEntryImportJobStatus,
  now = Date.now(),
): number {
  if (status === 'needs_bank_mapping' || status === 'needs_master_mapping' || status === 'needs_category_mapping') {
    return BANK_IMPORT_POLL_MAPPING_MS
  }
  return now - trackingStartedAt >= BANK_IMPORT_POLL_BACKOFF_AFTER_MS
    ? BANK_IMPORT_POLL_SLOW_MS
    : BANK_IMPORT_POLL_FAST_MS
}

export function readStoredBankImportJobId(): string | null {
  try {
    const raw = localStorage.getItem(BANK_IMPORT_JOB_STORAGE_KEY)
    if (!raw) return null
    const trimmed = raw.trim()
    return trimmed || null
  } catch {
    return null
  }
}

export function writeStoredBankImportJobId(jobId: string | null): void {
  try {
    if (!jobId) localStorage.removeItem(BANK_IMPORT_JOB_STORAGE_KEY)
    else localStorage.setItem(BANK_IMPORT_JOB_STORAGE_KEY, jobId)
  } catch {
    /* ignore quota / private mode */
  }
}

export function bankImportStatusLabel(status: BankEntryImportJobStatus): string {
  switch (status) {
    case 'queued':
      return 'Queued'
    case 'processing':
      return 'Processing'
    case 'needs_bank_mapping':
      return 'Needs bank mapping'
    case 'needs_master_mapping':
      return 'Needs party mapping'
    case 'needs_category_mapping':
      return 'Needs category mapping'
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

export function bankImportToastKind(
  status: BankEntryImportJobStatus,
): 'success' | 'warning' | 'error' | 'info' {
  if (status === 'completed') return 'success'
  if (status === 'partial' || status === 'cancelled' || status === 'needs_bank_mapping' || status === 'needs_master_mapping' || status === 'needs_category_mapping') return 'warning'
  if (status === 'failed') return 'error'
  return 'info'
}

export function bankImportSummaryMessage(job: {
  status: BankEntryImportJobStatus
  successCount: number
  skippedCount: number
  failedCount: number
  message?: string
  errorSummary?: string
  unresolvedBanks?: { alias: string }[]
  unresolvedCategories?: { alias: string }[]
  unresolvedSubCategories?: { alias: string }[]
}): string {
  const base = `${job.successCount} imported, ${job.skippedCount} skipped, ${job.failedCount} failed`
  if (job.status === 'needs_bank_mapping') {
    const n = job.unresolvedBanks?.length ?? 0
    return n > 0
      ? `Map ${n} Bank Type value(s) to continue import`
      : 'Bank mapping required — map aliases then resume'
  }
  if (job.status === 'needs_master_mapping') {
    return 'Party / investor mapping required — map vendors, secondary sites, or investors, then resume'
  }
  if (job.status === 'needs_category_mapping') {
    const cat = job.unresolvedCategories?.length ?? 0
    const sub = job.unresolvedSubCategories?.length ?? 0
    const parts: string[] = []
    if (cat > 0) parts.push(`${cat} Particular → Expense Category`)
    if (sub > 0) parts.push(`${sub} Details-T → Expense Sub Category`)
    return parts.length > 0
      ? `Map ${parts.join(' and ')} to continue import`
      : 'Expense category mapping required — Particular → Category, Details-T → Sub Category'
  }
  if (job.status === 'completed') return `Bank import completed — ${base}`
  if (job.status === 'partial') return `Bank import finished with errors — ${base}`
  if (job.status === 'cancelled') return `Bank import cancelled — ${base}`
  if (job.status === 'failed') {
    return job.errorSummary || job.message || `Bank import failed — ${base}`
  }
  return base
}

/** Status filter for restoring / listing in-flight jobs including mapping pause. */
export const BANK_IMPORT_ACTIVE_STATUS_QUERY = 'queued,processing,needs_bank_mapping,needs_master_mapping,needs_category_mapping'
