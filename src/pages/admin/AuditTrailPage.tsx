import { useCallback, useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import { PageHeader, Field, EmptyState } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import * as auditLogsApi from '../../api/resources/auditLogs'
import type { AuditLogDto } from '../../api/commonTypes'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { canReadAudit } from '../../lib/permissions'
import { isApiEnabled } from '../../config/env'
import { messageFromApi } from '../../lib/apiErrors'
import { monthStartISO, todayISO } from '../../lib/format'
import { useSyncPageLoading } from '../../context/PageLoadingContext'

function formatDateTime(iso?: string): string {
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

export default function AuditTrailPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Audit Trail" desc="Connect to the backend API to view audit logs." />
  }
  return <AuditTrailContent />
}

function AuditTrailContent() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const allowed = canReadAudit(user)

  const [items, setItems] = useState<AuditLogDto[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [action, setAction] = useState('')
  const [resourceType, setResourceType] = useState('')
  const [actorUserId, setActorUserId] = useState('')
  const [fromDate, setFromDate] = useState(monthStartISO())
  const [toDate, setToDate] = useState(todayISO())
  useSyncPageLoading(loading)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => { setPage(1) }, [debouncedSearch, action, resourceType, actorUserId, fromDate, toDate])

  const refresh = useCallback(async () => {
    if (!allowed) return
    setLoading(true)
    try {
      const result = await auditLogsApi.listAuditLogs({
        page,
        limit,
        search: debouncedSearch || undefined,
        action: action.trim() || undefined,
        resourceType: resourceType.trim() || undefined,
        actorUserId: actorUserId.trim() || undefined,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
        sortBy: 'createdAt',
        sortOrder: 'desc',
      })
      setItems(result.items)
      setTotal(result.total)
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await logout()
        return
      }
      if (e instanceof ApiError && e.status === 403) {
        toast('You do not have permission to view audit logs', 'error')
        return
      }
      toast(messageFromApi(e), 'error')
    } finally {
      setLoading(false)
    }
  }, [allowed, page, limit, debouncedSearch, action, resourceType, actorUserId, fromDate, toDate, logout, toast])

  useEffect(() => { void refresh() }, [refresh])

  if (!allowed) {
    return <EmptyState title="Audit Trail" desc="You do not have permission to view audit logs." />
  }

  const activeFilterCount = [
    action, resourceType, actorUserId,
    fromDate !== monthStartISO() ? fromDate : null,
    toDate !== todayISO() ? toDate : null,
  ].filter(Boolean).length

  const columns: Column<AuditLogDto>[] = [
    {
      key: 'createdAt',
      header: 'When',
      render: (r) => <span className="cell-muted">{formatDateTime(r.createdAt)}</span>,
    },
    {
      key: 'actor',
      header: 'User',
      render: (r) => <span className="cell-strong">{r.actor?.name ?? r.actorUserId ?? '—'}</span>,
    },
    {
      key: 'action',
      header: 'Action',
      render: (r) => <span className="chip">{r.action}</span>,
    },
    {
      key: 'resourceType',
      header: 'Module / Resource',
      render: (r) => (
        <span>
          {r.resourceType}
          {r.resourceId ? <span className="muted" style={{ marginLeft: 6, fontSize: 12 }}>{r.resourceId.slice(0, 8)}…</span> : null}
        </span>
      ),
    },
  ]

  return (
    <div>
      <PageHeader
        title="Audit Trail"
        desc="Immutable record of data changes across modules"
        actions={
          <button type="button" className="btn" onClick={() => void refresh()} disabled={loading}>
            <RefreshCw size={16} /> Refresh
          </button>
        }
      />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date">
            <input className="input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="To date">
            <input className="input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
          <Field label="User ID">
            <input className="input" value={actorUserId} onChange={(e) => setActorUserId(e.target.value)} placeholder="Actor user UUID" />
          </Field>
          <Field label="Action">
            <input className="input" value={action} onChange={(e) => setAction(e.target.value)} placeholder="e.g. UPDATE" />
          </Field>
          <Field label="Resource type">
            <input className="input" value={resourceType} onChange={(e) => setResourceType(e.target.value)} placeholder="e.g. District" />
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn--block"
                onClick={() => {
                  setAction('')
                  setResourceType('')
                  setActorUserId('')
                  setFromDate(monthStartISO())
                  setToDate(todayISO())
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        </div>
      </CollapsibleFilterPanel>

      <DataTable
        columns={columns}
        rows={items}
        rowKey={(r) => r.id}
        searchText={(r) => `${r.action} ${r.resourceType} ${r.actor?.name ?? ''}`}
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search action / resource…"
        serverSide
        total={total}
        page={page}
        pageSize={limit}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setLimit(size); setPage(1) }}
        emptyTitle="No audit entries"
        emptyDesc="Try adjusting filters or date range."
        exportConfig={{
          filename: 'audit-logs',
          headers: ['When', 'User', 'Action', 'Resource', 'ResourceId'],
          mapRow: (r) => ({
            When: r.createdAt,
            User: r.actor?.name ?? r.actorUserId ?? '',
            Action: r.action,
            Resource: r.resourceType,
            ResourceId: r.resourceId ?? '',
          }),
        }}
      />
    </div>
  )
}
