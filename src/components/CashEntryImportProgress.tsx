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
import CashEntryImportMasterMapping from './CashEntryImportMasterMapping'
import { useCashEntryImport } from '../context/CashEntryImportContext'
import {
  CASH_IMPORT_AUTO_DISMISS_MS,
  cashImportStatusLabel,
  isCashImportJobTerminal,
  isCashImportNeedsMapping,
} from '../lib/cashEntryImportPoll'
import { countUnresolvedMasters, type CashEntryImportJobStatus } from '../api/cashEntryImportTypes'
import { sanitizeImportErrorMessage } from '../lib/apiErrors'
import { canWriteFinance } from '../lib/permissions'
import { useAuth } from '../context/AuthContext'

/** Show the floating pill only when user action is needed or the job has finished. */
function shouldShowProgressPill(status: CashEntryImportJobStatus): boolean {
  return isCashImportNeedsMapping(status) || isCashImportJobTerminal(status)
}

export default function CashEntryImportProgress() {
  const { user } = useAuth()
  const {
    job,
    summaryOpen,
    setSummaryOpen,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    downloadImportLog,
    clearJob,
  } = useCashEntryImport()
  const [busy, setBusy] = useState(false)
  const canWrite = canWriteFinance(user)

  useEffect(() => {
    if (!job || !isCashImportJobTerminal(job.status)) return
    const timer = window.setTimeout(() => {
      clearJob()
    }, CASH_IMPORT_AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [job?.jobId, job?.status, clearJob])

  if (!job) return null

  const terminal = isCashImportJobTerminal(job.status)
  const needsMapping = isCashImportNeedsMapping(job.status)
  const showPill = shouldShowProgressPill(job.status)
  const statusLabel = cashImportStatusLabel(job.status)
  const unresolved = job.unresolvedMasters ?? { sites: [], secondarySites: [], vendors: [], employees: [] }
  const unresolvedCount = countUnresolvedMasters(unresolved)
  const canDownloadLog = Boolean(job.logFileId) || job.errorReportAvailable
  const showRowCounts = !needsMapping

  const onCancel = async () => {
    setBusy(true)
    try {
      await cancelActiveJob()
    } finally {
      setBusy(false)
    }
  }

  const onRetry = async () => {
    setBusy(true)
    try {
      await retryActiveJob('failed_only')
      setSummaryOpen(false)
    } finally {
      setBusy(false)
    }
  }

  const onResume = async () => {
    setBusy(true)
    try {
      await resumeActiveJob()
    } finally {
      setBusy(false)
    }
  }

  const onResolve = async (mappings: Parameters<typeof resolveAndResume>[0]) => {
    setBusy(true)
    try {
      await resolveAndResume(mappings)
    } finally {
      setBusy(false)
    }
  }

  const onDownloadLog = async () => {
    setBusy(true)
    try {
      await downloadImportLog()
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {showPill && (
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
              <span>Cash import · {statusLabel}</span>
            </div>
            <div className="bank-import-progress__meta">
              {job.fileName}
              {needsMapping && unresolvedCount > 0
                ? ` · ${unresolvedCount} master value(s) to map`
                : ''}
            </div>
            {needsMapping ? (
              <div className="bank-import-progress__counts">
                <span className="muted" style={{ fontSize: 12.5 }}>
                  Paused — map Site, Vendor, and Employee values to continue
                </span>
              </div>
            ) : (
              <>
                <div className="bank-import-progress__bar">
                  <div
                    className="bank-import-progress__bar-fill"
                    style={{ width: `${Math.min(100, Math.max(0, job.percent))}%` }}
                  />
                </div>
                <div className="bank-import-progress__counts">
                  {showRowCounts && (
                    <>
                      <span>{Math.round(job.percent)}%</span>
                      <span>
                        {job.processedRows}/{job.totalRows || '—'} rows
                      </span>
                      <span className="ok">{job.successCount} ok</span>
                      <span className="skip">{job.skippedCount} skip</span>
                      <span className="fail">{job.failedCount} fail</span>
                    </>
                  )}
                </div>
              </>
            )}
          </button>
          <div className="bank-import-progress__actions">
            {needsMapping && canWrite && (
              <button
                type="button"
                className="btn btn--sm btn--primary"
                disabled={busy}
                onClick={() => setSummaryOpen(true)}
              >
                Map masters
              </button>
            )}
            {job.canCancel && canWrite && needsMapping && (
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
      )}

      <Modal
        open={summaryOpen}
        title={needsMapping ? 'Map masters' : 'Cash import'}
        // subtitle={
        //   needsMapping
        //     ? 'Select or create Site, Vendor, and Employee records for each Excel value'
        //     : statusLabel
        // }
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
                  title="One Excel with Success and Failed sheets"
                >
                  <Download size={15} /> Download import log
                </button>
              )}
              {job.canResume && unresolvedCount === 0 && canWrite && (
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
            <span className="chip">{statusLabel}</span>
          </div>
        </div>

        {!needsMapping && (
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
        )}

        {(job.errorSummary || job.message) && !needsMapping && (
          <div className="row" style={{ gap: 6, color: 'var(--red)', fontSize: 13, marginBottom: 12 }}>
            <AlertTriangle size={15} />
            <span>
              {sanitizeImportErrorMessage(
                job.errorSummary || job.message,
                'The import could not be completed. Download the import log for row-level details.',
              )}
            </span>
          </div>
        )}

        {needsMapping && canWrite && (
          <CashEntryImportMasterMapping
            unresolved={unresolved}
            busy={busy}
            onSubmit={onResolve}
          />
        )}

        {needsMapping && !canWrite && (
          <div className="row" style={{ gap: 6, color: 'var(--orange)', fontSize: 13 }}>
            <AlertTriangle size={15} />
            This import is waiting for master mapping. You need write access to map values.
          </div>
        )}
      </Modal>
    </>
  )
}
