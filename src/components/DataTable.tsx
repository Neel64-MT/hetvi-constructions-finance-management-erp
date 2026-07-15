import { useMemo, useState, type ReactNode } from 'react'
import { Search, ChevronLeft, ChevronRight } from 'lucide-react'
import { EmptyState } from './ui'

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  align?: 'left' | 'right'
  className?: string
}

interface DataTableProps<T> {
  columns: Column<T>[]
  rows: T[]
  /** returns searchable text for a row */
  searchText?: (row: T) => string
  searchPlaceholder?: string
  pageSize?: number
  emptyTitle?: string
  emptyDesc?: string
  toolbarRight?: ReactNode
  rowKey?: (row: T) => string
}

export default function DataTable<T>({
  columns, rows, searchText, searchPlaceholder = 'Search…', pageSize = 10,
  emptyTitle, emptyDesc, toolbarRight, rowKey,
}: DataTableProps<T>) {
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q || !searchText) return rows
    return rows.filter((r) => searchText(r).toLowerCase().includes(q))
  }, [rows, query, searchText])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const currentPage = Math.min(page, totalPages)
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  return (
    <div>
      {(searchText || toolbarRight) && (
        <div className="table-toolbar">
          {searchText ? (
            <div className="search-box">
              <Search size={15} />
              <input
                value={query}
                placeholder={searchPlaceholder}
                onChange={(e) => { setQuery(e.target.value); setPage(1) }}
              />
            </div>
          ) : <span />}
          {toolbarRight}
        </div>
      )}

      {filtered.length === 0 ? (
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
                Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filtered.length)} of {filtered.length}
              </span>
              <div className="pagination__controls">
                <button className="icon-btn" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}>
                  <ChevronLeft size={16} />
                </button>
                <span className="chip">{currentPage} / {totalPages}</span>
                <button className="icon-btn" disabled={currentPage === totalPages} onClick={() => setPage(currentPage + 1)}>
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
