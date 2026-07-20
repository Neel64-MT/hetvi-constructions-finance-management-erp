import { useMemo, useState, type ReactNode } from 'react'
import { Search, ChevronLeft, ChevronRight, FileDown } from 'lucide-react'
import { EmptyState } from './ui'
import { downloadSheet } from '../lib/excel'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  align?: 'left' | 'right'
  className?: string
}

export interface ExportConfig<T> {
  filename: string
  headers: string[]
  mapRow: (row: T) => Record<string, unknown>
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  /** returns searchable text for a row */
  searchText?: (row: T) => string
  searchPlaceholder?: string
  /** Controlled search query — when set with onSearchChange, parent owns the query */
  searchQuery?: string
  onSearchChange?: (query: string) => void
  pageSize?: number
  emptyTitle?: string
  emptyDesc?: string
  toolbarRight?: ReactNode
  rowKey?: (row: T) => string
  exportConfig?: ExportConfig<T>
  serverSide?: boolean
  total?: number
  page?: number
  onPageChange?: (page: number) => void
  loading?: boolean
}

export default function DataTable<T>({
  columns, rows, searchText, searchPlaceholder = 'Search…',
  searchQuery: controlledQuery, onSearchChange, pageSize = 10,
  emptyTitle, emptyDesc, toolbarRight, rowKey, exportConfig,
  serverSide, total: serverTotal, page: serverPage, onPageChange, loading,
}: DataTableProps<T>) {
  const [internalQuery, setInternalQuery] = useState('')
  const [internalPage, setInternalPage] = useState(1)
  const isControlled = controlledQuery !== undefined && !!onSearchChange
  const query = isControlled ? controlledQuery : internalQuery
  const setQuery = (q: string) => {
    if (isControlled) onSearchChange!(q)
    else setInternalQuery(q)
  }

  const filtered = useMemo(() => {
    if (serverSide) return rows
    const q = query.trim().toLowerCase()
    if (!q || !searchText) return rows
    return rows.filter((r) => searchText(r).toLowerCase().includes(q))
  }, [rows, query, searchText, serverSide])

  const totalCount = serverSide ? (serverTotal ?? rows.length) : filtered.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const currentPage = serverSide ? Math.min(serverPage ?? 1, totalPages) : Math.min(internalPage, totalPages)
  const pageRows = serverSide
    ? rows
    : filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const goPage = (p: number) => {
    if (serverSide && onPageChange) onPageChange(p)
    else setInternalPage(p)
  }

  const handleExport = () => {
    if (!exportConfig) return
    const mapped = (serverSide ? rows : filtered).map(exportConfig.mapRow)
    downloadSheet(exportConfig.filename, mapped, exportConfig.headers)
  }

  const showToolbar = !!(searchText || toolbarRight || exportConfig)

  return (
    <div>
      {showToolbar && (
        <div className="table-toolbar">
          {searchText ? (
            <div className="search-box">
              <Search size={15} />
              <input
                value={query}
                placeholder={searchPlaceholder}
                onChange={(e) => { setQuery(e.target.value); if (!serverSide) goPage(1); else onPageChange?.(1) }}
              />
            </div>
          ) : <span />}
          <div className="row" style={{ gap: 8, marginLeft: 'auto' }}>
            {toolbarRight}
            {exportConfig && (
              <button type="button" className="btn" onClick={handleExport} disabled={totalCount === 0}>
                <FileDown size={16} /> Export
              </button>
            )}
          </div>
        </div>
      )}

      {loading ? (
        <div className="table-wrap">
          <p className="muted" style={{ padding: 24 }}>Loading…</p>
        </div>
      ) : totalCount === 0 ? (
        <div className="table-wrap">
          <EmptyState title={emptyTitle ?? 'No records'} desc={emptyDesc ?? 'Try adjusting your search or filters.'} />
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  {columns.map((c) => (
                    <th key={c.key} className={c.align === 'right' ? 'num' : ''}>{c.header}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r, i) => (
                  <tr key={rowKey ? rowKey(r) : i}>
                    {columns.map((c) => (
                      <td key={c.key} className={`${c.align === 'right' ? 'num' : ''} ${c.className ?? ''}`}>
                        {c.render(r)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="pagination">
              <span className="pagination__info">
                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount}
              </span>
              <div className="pagination__controls">
                <button className="icon-btn" disabled={currentPage === 1} onClick={() => goPage(currentPage - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <span className="chip">{currentPage} / {totalPages}</span>
                <button className="icon-btn" disabled={currentPage === totalPages} onClick={() => goPage(currentPage + 1)}>
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
