import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Search, ChevronLeft, ChevronRight, FileDown, ChevronUp, ChevronDown } from 'lucide-react'
import { EmptyState } from './ui'
import { downloadSheet } from '../lib/excel'
import { runServerExport } from '../lib/serverExport'
import { isApiEnabled } from '../config/env'
import { messageFromApi } from '../lib/apiErrors'
import { sortRowsByColumn, type SortOrder } from '../lib/tableSort'
import { useToast } from './Toast'

export type { SortOrder } from '../lib/tableSort'

export const PAGE_SIZE_OPTIONS = [5, 10, 25, 50, 100] as const

function nearestPageSize(n: number): number {
  if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(n)) return n
  return PAGE_SIZE_OPTIONS.reduce(
    (best, opt) => (Math.abs(opt - n) < Math.abs(best - n) ? opt : best),
    PAGE_SIZE_OPTIONS[1],
  )
}

export interface Column<T> {
  key: string
  header: string
  render: (row: T) => ReactNode
  align?: 'left' | 'right'
  className?: string
  /** Fixed column width (px number or CSS length). Keeps layout stable across rows/pages. */
  width?: number | string
  sortable?: boolean
  /** Value used for client-side sorting. Required when sortable is true. */
  sortValue?: (row: T) => string | number | null | undefined
  /** When serverSide is true, sort this column on the current page only (no API sort). */
  clientSortOnly?: boolean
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
  /** When set with controlled pageSize (serverSide), parent owns page size */
  onPageSizeChange?: (size: number) => void
  emptyTitle?: string
  emptyDesc?: string
  /** Rendered before the search box (e.g. parent filter on master pages). */
  toolbarStart?: ReactNode
  toolbarRight?: ReactNode
  rowKey?: (row: T) => string
  exportConfig?: ExportConfig<T>
  /**
   * When provided (API mode), export fetches the full dataset instead of the current page.
   * Return already-mapped rows matching exportConfig.headers keys, OR raw rows to map via mapRow.
   */
  fetchExportRows?: () => Promise<T[]>
  /** Prefer POST /exports when API is on (default true). */
  serverExport?: boolean
  /** Custom export handler (e.g. finance ?export=csv). When set, replaces default export. */
  onExport?: () => Promise<void>
  serverSide?: boolean
  total?: number
  page?: number
  onPageChange?: (page: number) => void
  loading?: boolean
  sortBy?: string | null
  sortOrder?: SortOrder
  onSortChange?: (sortBy: string, sortOrder: SortOrder) => void
  selectable?: boolean
  selectedKeys?: string[]
  onSelectedKeysChange?: (keys: string[]) => void
  isRowSelectable?: (row: T) => boolean
  /** When set, entire row is clickable (keyboard: Enter / Space). */
  onRowClick?: (row: T) => void
}

function SelectAllCheckbox({
  checked,
  indeterminate,
  disabled,
  onChange,
}: {
  checked: boolean
  indeterminate: boolean
  disabled?: boolean
  onChange: () => void
}) {
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (ref.current) ref.current.indeterminate = indeterminate && !checked
  }, [indeterminate, checked])
  return (
    <input
      ref={ref}
      type="checkbox"
      className="table-check"
      checked={checked}
      disabled={disabled}
      onChange={onChange}
      aria-label="Select all on this page"
    />
  )
}

export default function DataTable<T>({
  columns, rows, searchText, searchPlaceholder = 'Search…',
  searchQuery: controlledQuery, onSearchChange, pageSize: pageSizeProp = 10,
  onPageSizeChange,
  emptyTitle, emptyDesc, toolbarStart, toolbarRight, rowKey, exportConfig,
  fetchExportRows, serverExport: preferServerExport = true, onExport,
  serverSide, total: serverTotal, page: serverPage, onPageChange, loading: _loading,
  sortBy: controlledSortBy, sortOrder: controlledSortOrder, onSortChange,
  selectable, selectedKeys = [], onSelectedKeysChange, isRowSelectable,
  onRowClick,
}: DataTableProps<T>) {
  const { toast } = useToast()
  const [internalQuery, setInternalQuery] = useState('')
  const [internalPage, setInternalPage] = useState(1)
  const [internalPageSize, setInternalPageSize] = useState(() => nearestPageSize(pageSizeProp))
  const [exporting, setExporting] = useState(false)
  const [internalSortBy, setInternalSortBy] = useState<string | null>('date')
  const [internalSortOrder, setInternalSortOrder] = useState<SortOrder>('desc')
  const normalizedOnce = useRef(false)

  const sortControlled = controlledSortBy !== undefined && !!onSortChange
  const activeSortBy = sortControlled ? (controlledSortBy ?? null) : internalSortBy
  const activeSortOrder = sortControlled ? (controlledSortOrder ?? 'asc') : internalSortOrder

  const pageSizeControlled = typeof onPageSizeChange === 'function'
  const rawPageSize = pageSizeControlled ? pageSizeProp : internalPageSize
  const pageSize = nearestPageSize(rawPageSize)

  // Coerce legacy sizes (e.g. 12) onto the allowed set once
  useEffect(() => {
    if (normalizedOnce.current) return
    if ((PAGE_SIZE_OPTIONS as readonly number[]).includes(rawPageSize)) {
      normalizedOnce.current = true
      return
    }
    normalizedOnce.current = true
    const next = nearestPageSize(rawPageSize)
    if (pageSizeControlled) onPageSizeChange!(next)
    else setInternalPageSize(next)
  }, [rawPageSize, pageSizeControlled, onPageSizeChange])

  useEffect(() => {
    if (!pageSizeControlled) setInternalPageSize(nearestPageSize(pageSizeProp))
  }, [pageSizeProp, pageSizeControlled])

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

  const sorted = useMemo(() => {
    if (!activeSortBy) return filtered
    const col = columns.find((c) => c.key === activeSortBy)
    if (!col?.sortable || !col.sortValue) return filtered
    if (serverSide && sortControlled && !col.clientSortOnly) return filtered
    return sortRowsByColumn(filtered, col.sortValue, activeSortOrder)
  }, [filtered, columns, activeSortBy, activeSortOrder, serverSide, sortControlled])

  const totalCount = serverSide ? (serverTotal ?? rows.length) : sorted.length
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))
  const currentPage = serverSide ? Math.min(serverPage ?? 1, totalPages) : Math.min(internalPage, totalPages)
  const pageRows = serverSide
    ? sorted
    : sorted.slice((currentPage - 1) * pageSize, currentPage * pageSize)

  const goPage = (p: number) => {
    if (serverSide && onPageChange) onPageChange(p)
    else setInternalPage(p)
  }

  const changePageSize = (size: number) => {
    const next = nearestPageSize(size)
    if (pageSizeControlled) onPageSizeChange!(next)
    else setInternalPageSize(next)
    goPage(1)
  }

  const toggleSort = (col: Column<T>) => {
    if (!col.sortable) return
    const nextOrder: SortOrder =
      activeSortBy === col.key
        ? activeSortOrder === 'asc' ? 'desc' : 'asc'
        : 'asc'
    if (serverSide && sortControlled && !col.clientSortOnly) {
      onSortChange!(col.key, nextOrder)
      return
    }
    if (serverSide && sortControlled && col.clientSortOnly) {
      onSortChange!(col.key, nextOrder)
      return
    }
    setInternalSortBy(col.key)
    setInternalSortOrder(nextOrder)
    if (!serverSide) goPage(1)
  }

  const renderSortIcon = (col: Column<T>) => {
    if (!col.sortable) return null
    const active = activeSortBy === col.key
    const Icon = active && activeSortOrder === 'asc' ? ChevronUp : ChevronDown
    return (
      <Icon
        size={14}
        className="th-sort__icon"
        style={{ opacity: active ? 1 : 0.35 }}
        aria-hidden
      />
    )
  }

  const handleExport = async () => {
    if (!exportConfig && !onExport) return
    setExporting(true)
    try {
      if (onExport) {
        await onExport()
        toast('Export ready')
        return
      }
      if (!exportConfig) return
      let source = serverSide ? rows : filtered
      if (fetchExportRows) {
        source = await fetchExportRows()
      }
      const mapped = source.map(exportConfig.mapRow)
      if (isApiEnabled() && preferServerExport) {
        await runServerExport({
          filename: exportConfig.filename,
          headers: exportConfig.headers,
          rows: mapped,
          format: 'excel',
        })
      } else {
        await downloadSheet(exportConfig.filename, mapped, exportConfig.headers)
      }
      toast('Export ready')
    } catch (e) {
      toast(messageFromApi(e, 'Export failed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys])
  const pageSelectableKeys = useMemo(() => {
    if (!selectable || !rowKey) return [] as string[]
    return pageRows
      .filter((r) => (isRowSelectable ? isRowSelectable(r) : true))
      .map((r) => rowKey(r))
  }, [selectable, rowKey, pageRows, isRowSelectable])
  const pageSelectedCount = pageSelectableKeys.filter((k) => selectedSet.has(k)).length
  const allPageSelected = pageSelectableKeys.length > 0 && pageSelectedCount === pageSelectableKeys.length
  const somePageSelected = pageSelectedCount > 0 && !allPageSelected

  const toggleKey = (key: string) => {
    if (!onSelectedKeysChange) return
    if (selectedSet.has(key)) onSelectedKeysChange(selectedKeys.filter((k) => k !== key))
    else onSelectedKeysChange([...selectedKeys, key])
  }

  const togglePage = () => {
    if (!onSelectedKeysChange) return
    if (allPageSelected) {
      const drop = new Set(pageSelectableKeys)
      onSelectedKeysChange(selectedKeys.filter((k) => !drop.has(k)))
      return
    }
    const next = new Set(selectedKeys)
    for (const k of pageSelectableKeys) next.add(k)
    onSelectedKeysChange([...next])
  }

  const showSearch = !!(searchText || isControlled)
  const showToolbar = !!(showSearch || toolbarStart || toolbarRight || exportConfig || onExport || selectable)

  const colStyle = (c: Column<T>): CSSProperties | undefined => {
    if (c.width == null) return undefined
    const w = typeof c.width === 'number' ? `${c.width}px` : c.width
    return { width: w, maxWidth: w }
  }

  const fixedLayout = columns.some((c) => c.width != null)

  return (
    <div>
      {showToolbar && (
        <div className="table-toolbar">
          <div className="table-toolbar__start">
            {toolbarStart}
            {showSearch ? (
              <div className="search-box table-toolbar__search">
                <Search size={15} />
                <input
                  value={query}
                  placeholder={searchPlaceholder}
                  onChange={(e) => { setQuery(e.target.value); if (!serverSide) goPage(1); else onPageChange?.(1) }}
                />
              </div>
            ) : null}
          </div>
          <div className="table-toolbar__end">
            {toolbarRight}
            {(exportConfig || onExport) && (
              <button
                type="button"
                className="btn"
                onClick={() => void handleExport()}
                disabled={totalCount === 0 || exporting}
              >
                <FileDown size={16} /> {exporting ? 'Exporting…' : 'Export'}
              </button>
            )}
          </div>
        </div>
      )}

      {totalCount === 0 ? (
        <div className="table-wrap">
          <EmptyState title={emptyTitle ?? 'No records'} desc={emptyDesc ?? 'Try adjusting your search or filters.'} />
        </div>
      ) : (
        <>
          <div className="table-wrap">
            <table className={`table${fixedLayout ? ' table--fixed' : ''}`}>
              <thead>
                <tr>
                  {selectable && (
                    <th className="check">
                      <SelectAllCheckbox
                        checked={allPageSelected}
                        indeterminate={somePageSelected}
                        disabled={pageSelectableKeys.length === 0}
                        onChange={togglePage}
                      />
                    </th>
                  )}
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={[
                        c.align === 'right' ? 'num' : '',
                        c.sortable ? 'sortable' : '',
                        activeSortBy === c.key ? 'is-sorted' : '',
                        c.className ?? '',
                      ].filter(Boolean).join(' ')}
                      style={colStyle(c)}
                      aria-sort={
                        c.sortable && activeSortBy === c.key
                          ? activeSortOrder === 'asc' ? 'ascending' : 'descending'
                          : undefined
                      }
                    >
                      {c.sortable ? (
                        <button
                          type="button"
                          className={`th-sort${activeSortBy === c.key ? ' is-active' : ''}`}
                          onClick={() => toggleSort(c)}
                        >
                          <span>{c.header}</span>
                          {renderSortIcon(c)}
                        </button>
                      ) : (
                        c.header
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r, i) => {
                  const key = rowKey ? rowKey(r) : String(i)
                  const canSelect = Boolean(selectable && rowKey && (isRowSelectable ? isRowSelectable(r) : true))
                  const clickable = Boolean(onRowClick)
                  return (
                    <tr
                      key={key}
                      className={clickable ? 'table-row--clickable' : undefined}
                      role={clickable ? 'button' : undefined}
                      tabIndex={clickable ? 0 : undefined}
                      onClick={clickable ? () => onRowClick?.(r) : undefined}
                      onKeyDown={
                        clickable
                          ? (e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault()
                                onRowClick?.(r)
                              }
                            }
                          : undefined
                      }
                    >
                      {selectable && (
                        <td className="check">
                          <input
                            type="checkbox"
                            className="table-check"
                            checked={canSelect && selectedSet.has(key)}
                            disabled={!canSelect}
                            aria-label="Select row"
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              e.stopPropagation()
                              if (canSelect) toggleKey(key)
                            }}
                          />
                        </td>
                      )}
                      {columns.map((c) => (
                        <td
                          key={c.key}
                          className={[c.align === 'right' ? 'num' : '', c.className ?? ''].filter(Boolean).join(' ')}
                          style={colStyle(c)}
                        >
                          {c.render(r)}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <div className="pagination">
            <span className="pagination__info">
              Showing {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, totalCount)} of {totalCount}
            </span>
            <div className="pagination__controls">
              <label className="pagination__size">
                <span className="pagination__size-label">Rows</span>
                <select
                  className="select pagination__size-select"
                  value={pageSize}
                  onChange={(e) => changePageSize(Number(e.target.value))}
                  aria-label="Rows per page"
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="icon-btn" disabled={currentPage === 1} onClick={() => goPage(currentPage - 1)}>
                <ChevronLeft size={16} />
              </button>
              <span className="chip">{currentPage} / {totalPages}</span>
              <button type="button" className="icon-btn" disabled={currentPage === totalPages} onClick={() => goPage(currentPage + 1)}>
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
