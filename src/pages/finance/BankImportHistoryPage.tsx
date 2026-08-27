import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Download, Play, RefreshCw } from 'lucide-react'
import { PageHeader, EmptyState, Badge, Field } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import { useToast } from '../../components/Toast'
import * as bankEntryImportApi from '../../api/resources/bankEntryImport'
import type { BankEntryImportJobDto, BankEntryImportJobStatus } from '../../api/bankEntryImportTypes'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useBankEntryImport } from '../../context/BankEntryImportContext'
import { canImport, canWriteFinance } from '../../lib/permissions'
import { isApiEnabled } from '../../config/env'
import { messageFromApi } from '../../lib/apiErrors'
import { downloadBlob } from '../../lib/downloadBlob'
import { bankImportStatusLabel } from '../../lib/bankEntryImportPoll'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

function formatDateTime(iso?: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function statusKind(status: BankEntryImportJobStatus): 'active' | 'inactive' | 'capex' | 'opex' | 'other' {
  if (status === 'completed') return 'active'
  if (status === 'processing' || status === 'queued') return 'capex'
  if (status === 'needs_bank_mapping' || status === 'needs_master_mapping' || status === 'needs_category_mapping') return 'opex'
  if (status === 'partial') return 'opex'
  if (status === 'failed' || status === 'cancelled') return 'inactive'
  return 'other'
}

export default function BankImportHistoryPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Bank Import History" desc="Connect to the backend API to view import jobs." />
  }
  return <BankImportHistoryContent />
}

function BankImportHistoryContent() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const allowed = canImport(user)
  const canWrite = canWriteFinance(user)
  const { trackJob, setSummaryOpen } = useBankEntryImport()

  const [items, setItems] = useState<BankEntryImportJobDto[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  useSyncPageLoading(loading)

  useEffect(() => { setPage(1) }, [status])

  const refresh = useCallback(async () => {
    if (!allowed) return
    setLoading(true)
    try {
      const result = await bankEntryImportApi.listBankEntryImportJobs({
        page,
        limit,
        status: status || undefined,
      })
      setItems(result.items)
      setTotal(result.total)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to view import history', 'error')
        return
      }
      toast(messageFromApi(e), 'error')
    } finally {
      setLoading(false)
    }
  }, [allowed, page, limit, status, logout, toast])

  useEffect(() => { void refresh() }, [refresh])

  if (!allowed) {
    return <EmptyState title="Bank Import History" desc="You do not have permission to view import jobs." />
  }

  const onDownload = async (job: BankEntryImportJobDto) => {
    setBusyId(job.jobId)
    try {
      const result = job.logFileId
        ? await bankEntryImportApi.downloadBankEntryImportLog(job.jobId)
        : await bankEntryImportApi.downloadBankEntryImportErrors(job.jobId)
      downloadBlob(result.blob, result.filename || `bank-entry-import-log-${job.jobId}.xlsx`)
    } catch (e) {
      toast(messageFromApi(e, 'Could not download import log'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const onRetry = async (job: BankEntryImportJobDto) => {
    setBusyId(job.jobId)
    try {
      const next = await bankEntryImportApi.retryBankEntryImportJob(job.jobId, 'failed_only')
      trackJob(next)
      toast('Import retry queued', 'info')
      await refresh()
    } catch (e) {
      toast(messageFromApi(e, 'Could not retry import'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const onResume = async (job: BankEntryImportJobDto) => {
    setBusyId(job.jobId)
    try {
      const unresolved = job.unresolvedBanks ?? []
      if (unresolved.length > 0) {
        trackJob(job)
        setSummaryOpen(true)
        toast('Map remaining Bank Types before resume', 'warning')
        return
      }
      const next = await bankEntryImportApi.resumeBankEntryImportJob(job.jobId)
      trackJob(next)
      toast('Import resumed', 'info')
      await refresh()
    } catch (e) {
      toast(messageFromApi(e, 'Could not resume import'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const onOpenMapping = (job: BankEntryImportJobDto) => {
    trackJob(job)
    setSummaryOpen(true)
  }

  const columns: Column<BankEntryImportJobDto>[] = [
    {
      key: 'createdAt',
      header: 'Started',
      render: (r) => <span className="cell-muted nowrap">{formatDateTime(r.startedAt || r.createdAt)}</span>,
    },
    {
      key: 'fileName',
      header: 'File',
      render: (r) => <span className="cell-strong">{r.fileName}</span>,
    },
    {
      key: 'bank',
      header: 'Bank',
      render: (r) => {
        const n = r.unresolvedBanks?.length ?? 0
        if (r.status === 'needs_bank_mapping' && n > 0) {
          return <span className="cell-muted">{n} type(s) to map</span>
        }
        return <span className="cell-muted">{r.bankName || 'From Bank Type'}</span>
      },
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => <Badge kind={statusKind(r.status)}>{bankImportStatusLabel(r.status)}</Badge>,
    },
    {
      key: 'counts',
      header: 'Results',
      render: (r) => (
        <span className="cell-muted">
          {r.successCount} ok · {r.skippedCount} skip · {r.failedCount} fail
        </span>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (r) => (
        <span className="mono cell-muted">
          {Math.round(r.percent)}% · {r.processedRows}/{r.totalRows || 0}
        </span>
      ),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <span className="row-actions">
          {r.status === 'needs_bank_mapping' && canWrite && (
            <button
              type="button"
              className="icon-btn"
              title={(r.unresolvedBanks?.length ?? 0) > 0 ? 'Map Bank Types' : 'Resume import'}
              disabled={busyId === r.jobId}
              onClick={() => {
                if ((r.unresolvedBanks?.length ?? 0) > 0) onOpenMapping(r)
                else void onResume(r)
              }}
            >
              <Play size={15} />
            </button>
          )}
          {(r.status === 'needs_master_mapping' || r.status === 'needs_category_mapping') && canWrite && (
            <button
              type="button"
              className="icon-btn"
              title={
                r.status === 'needs_category_mapping'
                  ? 'Map Expense Categories'
                  : 'Map Party Names'
              }
              disabled={busyId === r.jobId}
              onClick={() => onOpenMapping(r)}
            >
              <Play size={15} />
            </button>
          )}
          {(r.errorReportAvailable || r.logFileId) && (
            <button
              type="button"
              className="icon-btn"
              title="Download import log (Success + Failed)"
              disabled={busyId === r.jobId}
              onClick={() => void onDownload(r)}
            >
              <Download size={15} />
            </button>
          )}
          {r.canRetry && canWrite && (
            <button
              type="button"
              className="icon-btn"
              title="Retry failed rows"
              disabled={busyId === r.jobId}
              onClick={() => void onRetry(r)}
            >
              <RefreshCw size={15} />
            </button>
          )}
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Bank Import History"
        desc="Previous Excel imports for bank entries"
        actions={
          <Link to="/bank" className="btn">
            <ArrowLeft size={16} /> Back to Bank Register
          </Link>
        }
      />

      <div style={{ maxWidth: 280, marginBottom: 16 }}>
        <Field label="Status">
          <select
            className="select"
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="">All</option>
            <option value="queued,processing,needs_bank_mapping,needs_master_mapping,needs_category_mapping">Running / mapping</option>
            <option value="needs_bank_mapping">Needs bank mapping</option>
            <option value="needs_master_mapping">Needs party mapping</option>
            <option value="needs_category_mapping">Needs category mapping</option>
            <option value="completed">Completed</option>
            <option value="partial">Partial</option>
            <option value="failed">Failed</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </Field>
      </div>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r.jobId}
        serverSide
        total={total}
        page={page}
        pageSize={limit}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setLimit(size); setPage(1) }}
        loading={false}
        emptyTitle="No import jobs"
        emptyDesc="Upload an Excel file from Bank Register to start an import."
        toolbarRight={
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        }
      />
    </div>
  )
}
