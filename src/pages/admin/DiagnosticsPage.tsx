import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { PageHeader, EmptyState, StatusBadge, Badge } from '../../components/ui'
import { useToast } from '../../components/Toast'
import * as healthApi from '../../api/resources/health'
import type { DiagnosticsDto, HealthDto } from '../../api/commonTypes'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { canReadDiagnostics } from '../../lib/permissions'
import { isApiEnabled } from '../../config/env'
import { messageFromApi } from '../../lib/apiErrors'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

function formatBytes(n: number): string {
  if (!Number.isFinite(n)) return '—'
  const mb = n / (1024 * 1024)
  return `${mb.toFixed(1)} MB`
}

export default function DiagnosticsPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Diagnostics" desc="Connect to the backend API to view health status." />
  }
  return <DiagnosticsContent />
}

function DiagnosticsContent() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const allowed = canReadDiagnostics(user)
  const [health, setHealth] = useState<HealthDto | null>(null)
  const [diag, setDiag] = useState<DiagnosticsDto | null>(null)
  const [loading, setLoading] = useState(false)
  const [apiOk, setApiOk] = useState<boolean | null>(null)
  useSyncPageLoading(loading)

  const refresh = useCallback(async () => {
    if (!allowed) return
    setLoading(true)
    try {
      const [h, d] = await Promise.all([
        healthApi.getHealth(),
        healthApi.getDiagnostics(),
      ])
      setHealth(h)
      setDiag(d)
      setApiOk(true)
    } catch (e) {
      setApiOk(false)
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to view diagnostics', 'error')
        return
      }
      toast(messageFromApi(e, 'Could not load diagnostics'), 'error')
    } finally {
      setLoading(false)
    }
  }, [allowed, logout, toast])

  useEffect(() => { void refresh() }, [refresh])

  if (!allowed) {
    return <EmptyState title="Diagnostics" desc="You do not have permission to view diagnostics." />
  }

  const appStatus = health?.status ?? diag?.status
  const dbStatus = health?.database ?? diag?.database
  const version = health?.version ?? diag?.version ?? '—'

  return (
    <div>
      <PageHeader
        title="Application Health"
        desc="Backend status, database connectivity, and runtime diagnostics"
        actions={
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />

      <div className="kpi-grid" style={{ marginBottom: 20 }}>
        <div className="kpi">
          <div className="kpi__label">Application Status</div>
          <div className="kpi__value" style={{ fontSize: 20 }}>
            {appStatus === 'ok' ? (
              <Badge kind="active">OK</Badge>
            ) : appStatus === 'degraded' ? (
              <Badge kind="inactive">Degraded</Badge>
            ) : (
              <span className="muted">—</span>
            )}
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__label">Database Status</div>
          <div className="kpi__value" style={{ fontSize: 20 }}>
            {dbStatus === 'up' ? (
              <StatusBadge status="active" />
            ) : dbStatus === 'down' ? (
              <StatusBadge status="inactive" />
            ) : (
              <span className="muted">—</span>
            )}
            <span style={{ marginLeft: 8, fontSize: 14 }}>{dbStatus ?? '—'}</span>
          </div>
        </div>
        <div className="kpi">
          <div className="kpi__label">Backend Version</div>
          <div className="kpi__value" style={{ fontSize: 20 }}>{version}</div>
        </div>
        <div className="kpi">
          <div className="kpi__label">API Status</div>
          <div className="kpi__value" style={{ fontSize: 20 }}>
            {apiOk === true ? <Badge kind="active">Reachable</Badge> : apiOk === false ? <Badge kind="inactive">Unreachable</Badge> : '—'}
          </div>
        </div>
      </div>

      {diag && (
        <div className="summary-box" style={{ fontSize: 13.5 }}>
          <div className="row" style={{ gap: 24, flexWrap: 'wrap' }}>
            <div>
              <div className="muted">Node</div>
              <div>{diag.nodeVersion}</div>
            </div>
            <div>
              <div className="muted">Platform</div>
              <div>{diag.platform}</div>
            </div>
            <div>
              <div className="muted">Uptime</div>
              <div>{Math.floor(diag.uptimeSeconds / 60)} min</div>
            </div>
            <div>
              <div className="muted">Memory (heap)</div>
              <div>{formatBytes(diag.memory.heapUsed)} / {formatBytes(diag.memory.heapTotal)}</div>
            </div>
            <div>
              <div className="muted">RSS</div>
              <div>{formatBytes(diag.memory.rss)}</div>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <div className="muted" style={{ marginBottom: 6 }}>Environment (safe subset)</div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {Object.entries(diag.environment).map(([k, v]) => (
                <span key={k} className="chip">{k}: {String(v)}</span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
