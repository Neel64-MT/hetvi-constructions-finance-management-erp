import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Download, RefreshCw } from 'lucide-react'
import { PageHeader, EmptyState, Badge, Field } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import { useToast } from '../../components/Toast'
import * as billImportApi from '../../api/resources/billImport'
import type { BillImportJobDto, BillImportJobStatus } from '../../api/billImportTypes'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useBillImport } from '../../context/BillImportContext'
import { canImport, canWriteBills } from '../../lib/permissions'
import { isApiEnabled } from '../../config/env'
import { messageFromApi } from '../../lib/apiErrors'
import { downloadBlob } from '../../lib/downloadBlob'
import { billImportStatusLabel } from '../../lib/billImportPoll'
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

function statusKind(status: BillImportJobStatus): 'active' | 'inactive' | 'capex' | 'opex' | 'other' {
  if (status === 'completed') return 'active'
  if (status === 'processing' || status === 'queued') return 'capex'
  if (status === 'partial') return 'opex'
  if (status === 'failed' || status === 'cancelled') return 'inactive'
  return 'other'
}

export default function BillImportHistoryPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Bill Import History" desc="Connect to the backend API to view import jobs." />
  }
  return <BillImportHistoryContent />
}

function BillImportHistoryContent() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const allowed = canImport(user)
  const canWrite = canWriteBills(user)
  const { trackJob, openJobSummary } = useBillImport()

  const [items, setItems] = useState<BillImportJobDto[]>([])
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
      const result = await billImportApi.listBillImportJobs({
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
    return <EmptyState title="Bill Import History" desc="You do not have permission to view import jobs." />
  }

  const onDownload = async (job: BillImportJobDto) => {
    setBusyId(job.jobId)
    try {
      const result = await billImportApi.downloadBillImportLog(job.jobId)
      downloadBlob(result.blob, result.filename || `bill-import-${job.jobId}.xlsx`)
    } catch (e) {
      toast(messageFromApi(e, 'Download failed'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const onRetry = async (job: BillImportJobDto) => {
    setBusyId(job.jobId)
    try {
      const next = await billImportApi.retryBillImportJob(job.jobId, 'failed_only')
      trackJob(next)
      toast('Import retry queued', 'info')
      void refresh()
    } catch (e) {
      toast(messageFromApi(e, 'Retry failed'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const onOpenSummary = (job: BillImportJobDto) => {
    openJobSummary(job)
  }

  const columns: Column<BillImportJobDto>[] = [
    {
      key: 'file',
      header: 'File',
      render: (r) => (
        <button type="button" className="linkish" onClick={() => onOpenSummary(r)}>
          {r.fileName}
        </button>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      render: (r) => (
        <Badge kind={statusKind(r.status)}>{billImportStatusLabel(r.status)}</Badge>
      ),
    },
    {
      key: 'progress',
      header: 'Progress',
      render: (r) => `${r.processedRows}/${r.totalRows || 0} (${Math.round(r.percent)}%)`,
    },
    {
      key: 'counts',
      header: 'Ok / Skip / Fail',
      render: (r) => `${r.successCount} / ${r.skippedCount} / ${r.failedCount}`,
    },
    {
      key: 'error',
      header: 'Error',
      render: (r) => {
        const msg = r.errorSummary || r.message
        if (!msg && r.failedCount <= 0) return '—'
        const text = msg
          || (r.failedCount > 0 ? `${r.failedCount} row(s) failed — open file for details` : '—')
        return (
          <span
            title={text}
            style={{
              display: 'inline-block',
              maxWidth: 280,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
              color: r.failedCount > 0 || r.status === 'failed' || r.status === 'partial' ? 'var(--red)' : undefined,
              fontSize: 12,
            }}
          >
            {text}
          </span>
        )
      },
    },
    {
      key: 'created',
      header: 'Started',
      render: (r) => formatDateTime(r.startedAt ?? r.createdAt),
    },
    {
      key: 'completed',
      header: 'Completed',
      render: (r) => formatDateTime(r.completedAt),
    },
    {
      key: 'actions',
      header: '',
      align: 'right',
      render: (r) => (
        <span className="row-actions">
          {(r.errorReportAvailable || r.logFileId) && (
            <button
              type="button"
              className="icon-btn"
              title="Download import log"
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
        title="Bill Import History"
        desc="Previous Excel imports for Bill Register"
        actions={
          <Link to="/bills/inward" className="btn">
            <ArrowLeft size={16} /> Back to Bill Register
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
            <option value="queued,processing">Running</option>
            <option value="needs_master_mapping">Needs mapping</option>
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
        loading={loading}
        emptyTitle="No import jobs"
        emptyDesc="Upload an Excel file from Bill Register to start an import."
        toolbarRight={
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        }
      />
    </div>
  )
}
