import { useCallback, useEffect, useState } from 'react'
import { PageHeader, Field, EmptyState } from '../../components/ui'
import DataTable, { type Column } from '../../components/DataTable'
import CollapsibleFilterPanel from '../../components/CollapsibleFilterPanel'
import { useToast } from '../../components/Toast'
import * as activityLogsApi from '../../api/resources/activityLogs'
import type { ActivityCategory, ActivityLogDto } from '../../api/commonTypes'
import { ApiError } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { canReadActivity } from '../../lib/permissions'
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

export default function ActivityLogPage() {
  if (!isApiEnabled()) {
    return <EmptyState title="Activity Logs" desc="Connect to the backend API to view activity logs." />
  }
  return <ActivityLogContent />
}

function ActivityLogContent() {
  const { toast } = useToast()
  const { user, logout } = useAuth()
  const allowed = canReadActivity(user)

  const [items, setItems] = useState<ActivityLogDto[]>([])
  const [page, setPage] = useState(1)
  const [limit, setLimit] = useState(10)
  const [total, setTotal] = useState(0)
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [loading, setLoading] = useState(false)
  const [category, setCategory] = useState<'' | ActivityCategory>('')
  const [moduleFilter, setModuleFilter] = useState('')
  const [action, setAction] = useState('')
  const [fromDate, setFromDate] = useState(monthStartISO())
  const [toDate, setToDate] = useState(todayISO())
  useSyncPageLoading(loading)

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search), 300)
    return () => window.clearTimeout(t)
  }, [search])

  useEffect(() => { setPage(1) }, [debouncedSearch, category, moduleFilter, action, fromDate, toDate])

  const refresh = useCallback(async () => {
    if (!allowed) return
    setLoading(true)
    try {
      const result = await activityLogsApi.listActivityLogs({
        page,
        limit,
        search: debouncedSearch || undefined,
        category: category || undefined,
        module: moduleFilter.trim() || undefined,
        action: action.trim() || undefined,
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
        toast('You do not have permission to view activity logs', 'error')
        return
      }
      toast(messageFromApi(e), 'error')
    } finally {
      setLoading(false)
    }
  }, [allowed, page, limit, debouncedSearch, category, moduleFilter, action, fromDate, toDate, logout, toast])

  useEffect(() => { void refresh() }, [refresh])

  if (!allowed) {
    return <EmptyState title="Activity Logs" desc="You do not have permission to view activity logs." />
  }

  const activeFilterCount = [
    category, moduleFilter, action,
    fromDate !== monthStartISO() ? fromDate : null,
    toDate !== todayISO() ? toDate : null,
  ].filter(Boolean).length

  const columns: Column<ActivityLogDto>[] = [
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
      key: 'module',
      header: 'Module',
      render: (r) => <span className="cell-muted">{r.module ?? '—'}</span>,
    },
    {
      key: 'createdAt',
      header: 'Timestamp',
      render: (r) => <span className="cell-muted">{formatDateTime(r.createdAt)}</span>,
    },
  ]

  return (
    <div>
      <PageHeader title="Activity Logs" desc="User and system activity across the application" />

      <CollapsibleFilterPanel activeFilterCount={activeFilterCount}>
        <div className="filters">
          <Field label="From date">
            <input className="input" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </Field>
          <Field label="To date">
            <input className="input" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </Field>
          <Field label="Category">
            <select
              className="select"
              value={category}
              onChange={(e) => setCategory(e.target.value as '' | ActivityCategory)}
            >
              <option value="">All</option>
              <option value="user">User</option>
              <option value="api">API</option>
              <option value="system">System</option>
            </select>
          </Field>
          <Field label="Module">
            <input className="input" value={moduleFilter} onChange={(e) => setModuleFilter(e.target.value)} placeholder="e.g. masters" />
          </Field>
          <Field label="Action">
            <input className="input" value={action} onChange={(e) => setAction(e.target.value)} placeholder="Filter action" />
          </Field>
          <div style={{ display: 'flex', alignItems: 'end' }}>
            {activeFilterCount > 0 && (
              <button
                type="button"
                className="btn btn--block"
                onClick={() => {
                  setCategory('')
                  setModuleFilter('')
                  setAction('')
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
        searchText={(r) => `${r.action} ${r.module ?? ''} ${r.message ?? ''} ${r.actor?.name ?? ''}`}
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search activity…"
        serverSide
        total={total}
        page={page}
        pageSize={limit}
        onPageChange={setPage}
        onPageSizeChange={(size) => { setLimit(size); setPage(1) }}
        emptyTitle="No activity"
        emptyDesc="Try adjusting filters or date range."
        exportConfig={{
          filename: 'activity-logs',
          headers: ['User', 'Action', 'Module', 'Timestamp', 'Message'],
          mapRow: (r) => ({
            User: r.actor?.name ?? r.actorUserId ?? '',
            Action: r.action,
            Module: r.module ?? '',
            Timestamp: r.createdAt,
            Message: r.message ?? '',
          }),
        }}
      />
    </div>
  )
}
