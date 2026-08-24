import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  RefreshCw,
  X,
} from 'lucide-react'
import Modal from './Modal'
import BankEntryImportBankMapping from './BankEntryImportBankMapping'
import BankEntryImportVendorMapping from './BankEntryImportVendorMapping'
import BankEntryImportInvestorMapping from './BankEntryImportInvestorMapping'
import BankEntryImportCategoryMapping from './BankEntryImportCategoryMapping'
import { useBankEntryImport } from '../context/BankEntryImportContext'
import {
  BANK_IMPORT_AUTO_DISMISS_MS,
  bankImportStatusLabel,
  isBankImportJobTerminal,
  isBankImportNeedsMapping,
} from '../lib/bankEntryImportPoll'
import { canWriteFinance } from '../lib/permissions'
import { useAuth } from '../context/AuthContext'

export default function BankEntryImportProgress() {
  const { user } = useAuth()
  const {
    job,
    summaryOpen,
    setSummaryOpen,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    resolveVendorsAndResume,
    resolveCategoriesAndResume,
    downloadImportLog,
    clearJob,
  } = useBankEntryImport()
  const [busy, setBusy] = useState(false)
  const canWrite = canWriteFinance(user)

  useEffect(() => {
    if (!job) return
    // Success-style terminal banners (Completed / Completed with errors) auto-dismiss.
    if (job.status !== 'completed' && job.status !== 'partial') return
    const timer = window.setTimeout(() => {
      clearJob()
    }, BANK_IMPORT_AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [job?.jobId, job?.status, clearJob])

  if (!job) return null

  const terminal = isBankImportJobTerminal(job.status)
  const needsMapping = isBankImportNeedsMapping(job.status)
  const needsBankMapping = job.status === 'needs_bank_mapping'
  const needsVendorMapping = job.status === 'needs_master_mapping'
  const needsCategoryMapping = job.status === 'needs_category_mapping'
  const statusLabel = bankImportStatusLabel(job.status)
  const unresolved = job.unresolvedBanks ?? []
  const unresolvedVendors = job.unresolvedVendors ?? []
  const unresolvedInvestors = job.unresolvedInvestors ?? []
  const unresolvedCategories = job.unresolvedCategories ?? []
  const unresolvedSubCategories = job.unresolvedSubCategories ?? []
  const canShowResume =
    job.canResume &&
    canWrite &&
    (!needsBankMapping || unresolved.length === 0) &&
    (!needsVendorMapping ||
      ((job.unresolvedVendors?.length ?? 0) === 0 &&
        (job.unresolvedSecondarySites?.length ?? 0) === 0 &&
        (job.unresolvedInvestors?.length ?? 0) === 0)) &&
    (!needsCategoryMapping ||
      (unresolvedCategories.length === 0 && unresolvedSubCategories.length === 0))
  const canDownloadLog = Boolean(job.logFileId) || job.errorReportAvailable

  const onCancel = async () => {
    setBusy(true)
    try {
      await cancelActiveJob()
    } catch {
      /* toasted in context */
    } finally {
      setBusy(false)
    }
  }

  const onRetry = async () => {
    setBusy(true)
    try {
      await retryActiveJob('failed_only')
      setSummaryOpen(false)
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  const onResume = async () => {
    setBusy(true)
    try {
      await resumeActiveJob()
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  const onResolve = async (mappings: { alias: string; bankId: string }[]) => {
    setBusy(true)
    try {
      await resolveAndResume(mappings)
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  const onResolveVendors = async (payload: {
    mappings?: { alias: string; vendorId: string }[]
    secondarySiteMappings?: { alias: string; secondarySiteId: string }[]
    investorMappings?: { alias: string; investorId: string }[]
  }) => {
    setBusy(true)
    try {
      await resolveVendorsAndResume(payload)
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  const onResolveCategories = async (payload: {
    categoryMappings: { alias: string; categoryId: string }[]
    subCategoryMappings: {
      particularAlias: string
      alias: string
      categoryId: string
      subCategoryId: string
    }[]
  }) => {
    setBusy(true)
    try {
      await resolveCategoriesAndResume(payload)
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  const onDownloadLog = async () => {
    setBusy(true)
    try {
      await downloadImportLog()
    } catch {
      /* toasted */
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="bank-import-progress" role="status" aria-live="polite">
        <button
          type="button"
          className="bank-import-progress__main"
          onClick={() => setSummaryOpen(true)}
        >
          <div className="bank-import-progress__title">
            {terminal ? (
              job.status === 'failed' ? <AlertTriangle size={15} /> : <CheckCircle2 size={15} />
            ) : needsMapping ? (
              <AlertTriangle size={15} />
            ) : (
              <Loader2 size={15} className="spin" />
            )}
            <span>Bank import · {statusLabel}</span>
          </div>
          <div className="bank-import-progress__meta">
            {job.fileName}
            {job.bankName ? ` · ${job.bankName}` : ''}
            {needsBankMapping && unresolved.length > 0
              ? ` · ${unresolved.length} Bank Type(s) to map`
              : needsVendorMapping &&
                  (unresolvedVendors.length > 0 || unresolvedInvestors.length > 0)
              ? ` · ${unresolvedVendors.length + unresolvedInvestors.length} Party Name(s) to map`
              : needsCategoryMapping &&
                  (unresolvedCategories.length > 0 || unresolvedSubCategories.length > 0)
                ? ` · ${unresolvedCategories.length + unresolvedSubCategories.length} category value(s) to map`
              : ''}
          </div>
          <div className="bank-import-progress__bar">
            <div
              className="bank-import-progress__bar-fill"
              style={{ width: `${Math.min(100, Math.max(0, job.percent))}%` }}
            />
          </div>
          <div className="bank-import-progress__counts">
            <span>{Math.round(job.percent)}%</span>
            <span>
              {job.processedRows}/{job.totalRows || '—'} rows
            </span>
            <span className="ok">{job.successCount} ok</span>
            <span className="skip">{job.skippedCount} skip</span>
            <span className="fail">{job.failedCount} fail</span>
          </div>
        </button>
        <div className="bank-import-progress__actions">
          {needsMapping && canWrite && (
            <button
              type="button"
              className="btn btn--sm btn--primary"
              disabled={busy}
              onClick={() => setSummaryOpen(true)}
            >
              {needsBankMapping ? 'Map banks' : needsVendorMapping ? 'Map parties' : 'Map categories'}
            </button>
          )}
          {job.canCancel && canWrite && (
            <button
              type="button"
              className="btn btn--sm"
              disabled={busy}
              onClick={() => void onCancel()}
            >
              Cancel
            </button>
          )}
          {terminal && (
            <button
              type="button"
              className="icon-btn"
              title="Dismiss"
              disabled={busy}
              onClick={clearJob}
            >
              <X size={15} />
            </button>
          )}
        </div>
      </div>

      <Modal
        open={summaryOpen}
        title={
          needsBankMapping
            ? 'Map Bank Types'
            : needsVendorMapping
              ? 'Map Party Names'
              : needsCategoryMapping
                ? 'Map Expense Categories'
                : 'Bank import'
        }
        subtitle={
          needsBankMapping
            ? 'Select an existing bank or create a new one for each unmatched Bank Type'
            : needsVendorMapping
              ? 'Map each Party Name to a vendor or create a new vendor'
              : needsCategoryMapping
                ? 'Map Excel Particular and Details-T to Expense Category and Sub Category'
                : statusLabel
        }
        size={needsMapping ? 'lg' : 'md'}
        onClose={() => setSummaryOpen(false)}
        footer={
          <div className="row row--between" style={{ width: '100%' }}>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {canDownloadLog && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void onDownloadLog()}
                  title="One Excel with Success and Failed sheets (row + reason for failures)"
                >
                  <Download size={15} /> Download import log
                </button>
              )}
              {canShowResume && (
                <button
                  type="button"
                  className="btn btn--primary"
                  disabled={busy}
                  onClick={() => void onResume()}
                >
                  <Play size={15} /> Resume
                </button>
              )}
              {job.canRetry && canWrite && (
                <button
                  type="button"
                  className="btn"
                  disabled={busy}
                  onClick={() => void onRetry()}
                >
                  <RefreshCw size={15} /> Retry failed
                </button>
              )}
            </div>
            <button type="button" className="btn btn--primary" onClick={() => setSummaryOpen(false)}>
              Close
            </button>
          </div>
        }
      >
        <div className="summary-box" style={{ marginBottom: 14 }}>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span className="chip">
              <FileSpreadsheet size={14} /> {job.fileName}
            </span>
            {job.bankName && <span className="chip">{job.bankName}</span>}
            <span className="chip">{statusLabel}</span>
          </div>
        </div>

        <div className="row" style={{ gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
          <span className="chip" style={{ color: 'var(--green)' }}>
            <CheckCircle2 size={14} /> {job.successCount} imported
          </span>
          <span className="chip">{job.skippedCount} skipped</span>
          <span className="chip" style={{ color: 'var(--red)' }}>
            <AlertTriangle size={14} /> {job.failedCount} failed
          </span>
          <span className="chip">
            {job.processedRows}/{job.totalRows || 0} processed · {Math.round(job.percent)}%
          </span>
        </div>

        {(job.errorSummary || job.message) && !needsMapping && (
          <div className="row" style={{ gap: 6, color: 'var(--red)', fontSize: 13, marginBottom: 12 }}>
            <AlertTriangle size={15} />
            <span>{job.errorSummary || job.message}</span>
          </div>
        )}

        {needsBankMapping && canWrite && (
          <BankEntryImportBankMapping
            unresolvedBanks={unresolved}
            busy={busy}
            onSubmit={onResolve}
          />
        )}

        {needsVendorMapping && canWrite && (
          <>
            <BankEntryImportVendorMapping
              unresolvedVendors={unresolvedVendors}
              unresolvedSecondarySites={job.unresolvedSecondarySites ?? []}
              busy={busy}
              onSubmit={onResolveVendors}
            />
            <BankEntryImportInvestorMapping
              unresolvedInvestors={unresolvedInvestors}
              busy={busy}
              onSubmit={onResolveVendors}
            />
          </>
        )}

        {needsCategoryMapping && canWrite && (
          <BankEntryImportCategoryMapping
            unresolvedCategories={unresolvedCategories}
            unresolvedSubCategories={unresolvedSubCategories}
            busy={busy}
            onSubmit={onResolveCategories}
          />
        )}

        {needsMapping && !canWrite && (
          <div className="row" style={{ gap: 6, color: 'var(--orange)', fontSize: 13 }}>
            <AlertTriangle size={15} />
            This import is waiting for mapping. You need write access to map values and resume.
          </div>
        )}
      </Modal>
    </>
  )
}
