import { useEffect, useState } from 'react'
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  X,
} from 'lucide-react'
import Modal from './Modal'
import BillImportAgencyMapping from './BillImportAgencyMapping'
import CreateImportPartyModal from './CreateImportPartyModal'
import { useBillImport } from '../context/BillImportContext'
import {
  BILL_IMPORT_AUTO_DISMISS_MS,
  billImportStatusLabel,
  isBillImportJobTerminal,
  isBillImportNeedsMapping,
} from '../lib/billImportPoll'
import {
  countUnresolvedAgencies,
  type BillImportJobStatus,
  type BillImportRowDto,
} from '../api/billImportTypes'
import * as billImportApi from '../api/resources/billImport'
import { sanitizeImportErrorMessage } from '../lib/apiErrors'
import { isMissingPartyMasterError, partyNameFromImportRaw } from '../lib/importPartyMaster'
import { canWriteBills, canWriteMasters } from '../lib/permissions'
import { useAuth } from '../context/AuthContext'
import { useToast } from './Toast'

function shouldShowProgressPill(status: BillImportJobStatus): boolean {
  return isBillImportNeedsMapping(status) || isBillImportJobTerminal(status)
}

function rawCell(raw: unknown, key: string): string {
  if (!raw || typeof raw !== 'object') return '—'
  const v = (raw as Record<string, unknown>)[key]
  if (v == null) return '—'
  const s = String(v).trim()
  return s || '—'
}

function defaultJobError(job: {
  failedCount: number
  errorSummary?: string
  message?: string
}): string | null {
  const explicit = job.errorSummary || job.message
  if (explicit) return explicit
  if (job.failedCount > 0) {
    return job.failedCount === 1
      ? '1 row failed. See details below or download the import log.'
      : `${job.failedCount} rows failed. See details below or download the import log.`
  }
  return null
}

export default function BillImportProgress() {
  const { user } = useAuth()
  const {
    job,
    summaryOpen,
    setSummaryOpen,
    historyPreview,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    downloadImportLog,
    clearJob,
  } = useBillImport()
  const [busy, setBusy] = useState(false)
  const [failedRows, setFailedRows] = useState<BillImportRowDto[]>([])
  const [rowsLoading, setRowsLoading] = useState(false)
  const [createPartyName, setCreatePartyName] = useState<string | null>(null)
  const canWrite = canWriteBills(user)
  const canCreateParty = canWriteMasters(user)
  const { toast } = useToast()

  useEffect(() => {
    if (!job || !isBillImportJobTerminal(job.status) || historyPreview) return
    if (job.failedCount > 0) return
    if (summaryOpen) return
    const timer = window.setTimeout(() => {
      clearJob()
    }, BILL_IMPORT_AUTO_DISMISS_MS)
    return () => window.clearTimeout(timer)
  }, [job?.jobId, job?.status, job?.failedCount, summaryOpen, historyPreview, clearJob])

  useEffect(() => {
    if (!summaryOpen || !job?.jobId || job.failedCount <= 0 || isBillImportNeedsMapping(job.status)) {
      setFailedRows([])
      return
    }
    let cancelled = false
    setRowsLoading(true)
    void billImportApi
      .listBillImportRows(job.jobId, { status: 'failed', page: 1, limit: 100 })
      .then((result) => {
        if (!cancelled) setFailedRows(result.items)
      })
      .catch(() => {
        if (!cancelled) setFailedRows([])
      })
      .finally(() => {
        if (!cancelled) setRowsLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [summaryOpen, job?.jobId, job?.failedCount, job?.status])

  if (!job) return null

  const terminal = isBillImportJobTerminal(job.status)
  const needsMapping = isBillImportNeedsMapping(job.status)
  const showPill = shouldShowProgressPill(job.status) && !historyPreview
  const statusLabel = billImportStatusLabel(job.status)
  const unresolved = job.unresolvedMasters ?? { agencies: [] }
  const unresolvedCount = countUnresolvedAgencies(unresolved)
  const canDownloadLog = Boolean(job.logFileId) || job.errorReportAvailable
  const showRowCounts = !needsMapping
  const jobError = !needsMapping ? defaultJobError(job) : null
  const showFailedTable = !needsMapping && job.failedCount > 0

  const openCreateParty = (row: BillImportRowDto) => {
    if (!canCreateParty) {
      toast('You do not have permission to create agencies or vendors', 'error')
      return
    }
    setCreatePartyName(partyNameFromImportRaw(row.raw) || rawCell(row.raw, 'party') || 'New party')
  }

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

  const closeSummary = () => {
    setSummaryOpen(false)
    if (historyPreview) clearJob()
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
              <span>Bill import · {statusLabel}</span>
            </div>
            <div className="bank-import-progress__meta">
              {job.fileName}
              {needsMapping && unresolvedCount > 0
                ? ` · ${unresolvedCount} name(s) to map`
                : ''}
            </div>
            {needsMapping ? (
              <div className="bank-import-progress__counts">
                <span className="muted" style={{ fontSize: 12.5 }}>
                  Paused — map Party and Site names to continue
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
                Map names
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
      )}

      <Modal
        open={summaryOpen}
        title={needsMapping ? 'Map parties & sites' : 'Bill import'}
        size={needsMapping || showFailedTable ? 'lg' : 'md'}
        onClose={closeSummary}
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
            <button type="button" className="btn btn--primary" onClick={closeSummary}>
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

        {jobError && (
          <div className="row" style={{ gap: 6, color: 'var(--red)', fontSize: 13, marginBottom: 12, alignItems: 'flex-start' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} />
            <span>
              {sanitizeImportErrorMessage(
                jobError,
                'The import could not be completed. See failed rows below or download the import log.',
              )}
            </span>
          </div>
        )}

        {showFailedTable && (
          <div style={{ marginBottom: 8 }}>
            <div style={{ fontWeight: 600, fontSize: 13, marginBottom: 8 }}>
              Failed rows
              {failedRows.length > 0 && failedRows.length < job.failedCount
                ? ` (showing ${failedRows.length} of ${job.failedCount})`
                : ''}
            </div>
            {rowsLoading ? (
              <div className="muted" style={{ fontSize: 13 }}>Loading failed rows…</div>
            ) : failedRows.length === 0 ? (
              <div className="muted" style={{ fontSize: 13 }}>
                No row details available. Download the import log for Excel Row and Reason.
              </div>
            ) : (
              <div style={{ overflowX: 'auto', maxHeight: 320, border: '1px solid var(--border)', borderRadius: 8 }}>
                <table className="table" style={{ margin: 0, fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th>Excel Row</th>
                      <th>Party</th>
                      <th>Bill No</th>
                      <th>Site</th>
                      <th>Date</th>
                      <th>Field</th>
                      <th>Error</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {failedRows.map((row) => (
                      <tr key={row.id}>
                        <td className="mono">{row.excelRow || '—'}</td>
                        <td>{rawCell(row.raw, 'party')}</td>
                        <td>{rawCell(row.raw, 'billNo')}</td>
                        <td>{rawCell(row.raw, 'site')}</td>
                        <td>{rawCell(row.raw, 'date')}</td>
                        <td>{row.field || '—'}</td>
                        <td style={{ color: 'var(--red)', minWidth: 160 }}>{row.reason || '—'}</td>
                        <td>
                          {isMissingPartyMasterError(row.reason) && (
                            <button
                              type="button"
                              className="btn btn--sm btn--primary"
                              disabled={busy}
                              title="Create this Party Name in Agency and Vendor master"
                              onClick={() => openCreateParty(row)}
                            >
                              <Plus size={14} /> Create
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {needsMapping && canWrite && (
          <BillImportAgencyMapping
            unresolved={unresolved}
            busy={busy}
            onSubmit={onResolve}
          />
        )}

        {needsMapping && !canWrite && (
          <div className="row" style={{ gap: 6, color: 'var(--orange)', fontSize: 13 }}>
            <AlertTriangle size={15} />
            This import is waiting for party/site mapping. You need write access to map values.
          </div>
        )}
      </Modal>

      {canCreateParty && (
        <CreateImportPartyModal
          open={createPartyName != null}
          initialName={createPartyName ?? ''}
          onClose={() => setCreatePartyName(null)}
          onCreated={() => {
            toast('Party created. Click Retry failed to import the row.', 'info')
          }}
        />
      )}
    </>
  )
}
