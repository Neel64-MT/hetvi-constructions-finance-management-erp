import type { CellRange } from './address'
import { displayText } from './formatValue'
import type { SheetStore } from './sheetStore'
import {
  columnIsFiltered,
  compileFilterColumn,
  FILTER_LIMITS,
  filterKey,
  type FilterColumn,
  type FilterConditionType,
  type SheetFilter,
} from './sheetRules'
import { isBlankCell } from './types'

export const CONDITION_LABELS: { type: FilterConditionType; label: string }[] = [
  { type: 'empty', label: 'Is empty' },
  { type: 'notEmpty', label: 'Is not empty' },
  { type: 'textContains', label: 'Text contains' },
  { type: 'textNotContains', label: 'Text does not contain' },
  { type: 'textStartsWith', label: 'Text starts with' },
  { type: 'textEndsWith', label: 'Text ends with' },
  { type: 'textIs', label: 'Text is exactly' },
  { type: 'gt', label: 'Greater than' },
  { type: 'gte', label: 'Greater than or equal to' },
  { type: 'lt', label: 'Less than' },
  { type: 'lte', label: 'Less than or equal to' },
  { type: 'eq', label: 'Is equal to' },
  { type: 'neq', label: 'Is not equal to' },
  { type: 'between', label: 'Is between' },
]

export const NO_HIDDEN_ROWS: ReadonlySet<number> = new Set()

/** Displayed text of a cell and its number (dates are serial numbers), as filters see it. */
export function filterValueOf(store: SheetStore, row: number, col: number): { text: string; num: number | null } {
  const value = store.computed(row, col)
  return { text: displayText(value, store.get(row, col)), num: typeof value === 'number' ? value : null }
}

export const hasActiveColumns = (filter: SheetFilter | null | undefined) => !!filter?.columns.some(columnIsFiltered)

/** Data rows (below the header row) hidden by the filter, optionally ignoring one column's criteria. */
export function hiddenRowsFor(filter: SheetFilter, store: SheetStore, ignoreCol?: number): Set<number> {
  const hidden = new Set<number>()
  const tests = filter.columns
    .filter((c) => c.col !== ignoreCol && columnIsFiltered(c))
    .map((c) => ({ col: c.col, test: compileFilterColumn(c) }))
  if (tests.length === 0) return hidden
  for (let r = filter.range.r1 + 1; r <= filter.range.r2; r++) {
    for (const { col, test } of tests) {
      const { text, num } = filterValueOf(store, r, col)
      if (!test(text, num)) {
        hidden.add(r)
        break
      }
    }
  }
  return hidden
}

export interface FilterValue {
  key: string
  count: number
}

/** Distinct displayed values of a column's data rows, skipping `skipRows`; blanks sort last. */
export function distinctValues(
  filter: SheetFilter,
  store: SheetStore,
  col: number,
  skipRows: ReadonlySet<number> = NO_HIDDEN_ROWS,
): FilterValue[] {
  const counts = new Map<string, number>()
  for (let r = filter.range.r1 + 1; r <= filter.range.r2; r++) {
    if (skipRows.has(r)) continue
    const key = filterKey(filterValueOf(store, r, col).text)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => (a.key === '' ? 1 : b.key === '' ? -1 : collator.compare(a.key, b.key)))
}

/** Whether the value part (hidden / visible lists) of a column lets `key` through. */
export function valueShown(column: FilterColumn | undefined, key: string): boolean {
  if (!column) return true
  if (column.hidden?.includes(key)) return false
  if (column.visible && !column.visible.includes(key)) return false
  return true
}

/**
 * New value lists after the user (un)checks the `listed` values; values that were not listed
 * keep their previous state. Stores the hidden values unless only the visible list fits the limit.
 * Returns null when neither list fits.
 */
export function chooseValues(
  column: FilterColumn | undefined,
  universe: string[],
  listed: ReadonlySet<string>,
  unchecked: ReadonlySet<string>,
): Pick<FilterColumn, 'hidden' | 'visible'> | null {
  const hidden: string[] = []
  const visible: string[] = []
  for (const key of universe) {
    const show = listed.has(key) ? !unchecked.has(key) : valueShown(column, key)
    if (show) visible.push(key)
    else hidden.push(key)
  }
  if (hidden.length === 0) return {}
  if (hidden.length <= FILTER_LIMITS.MAX_VALUES) return { hidden }
  if (visible.length <= FILTER_LIMITS.MAX_VALUES) return { visible }
  return null
}

/** The column with new criteria; columns without criteria are removed. */
export function withColumn(filter: SheetFilter, column: FilterColumn): SheetFilter {
  const others = filter.columns.filter((c) => c.col !== column.col)
  return { ...filter, columns: columnIsFiltered(column) ? [...others, column].sort((a, b) => a.col - b.col) : others }
}

export const listedValueCount = (filter: SheetFilter) =>
  filter.columns.reduce((n, c) => n + (c.hidden?.length ?? 0) + (c.visible?.length ?? 0), 0)

/**
 * The block of non-empty cells around a cell (Excel's "current region"): grows while any cell
 * bordering the block, diagonals included, has content.
 */
export function detectRegion(store: SheetStore, row: number, col: number, rowCount: number, colCount: number): CellRange {
  const filled = (r: number, c: number) => r >= 0 && c >= 0 && r < rowCount && c < colCount && !isBlankCell(store.get(r, c))
  const box = { r1: row, c1: col, r2: row, c2: col }
  const rowHas = (r: number) => {
    for (let c = box.c1 - 1; c <= box.c2 + 1; c++) if (filled(r, c)) return true
    return false
  }
  const colHas = (c: number) => {
    for (let r = box.r1 - 1; r <= box.r2 + 1; r++) if (filled(r, c)) return true
    return false
  }
  for (let guard = 0; guard < 100_000; guard++) {
    if (box.r1 > 0 && rowHas(box.r1 - 1)) box.r1--
    else if (box.r2 < rowCount - 1 && rowHas(box.r2 + 1)) box.r2++
    else if (box.c1 > 0 && colHas(box.c1 - 1)) box.c1--
    else if (box.c2 < colCount - 1 && colHas(box.c2 + 1)) box.c2++
    else break
  }
  return box
}

/** Nearest visible row from `row`, searching in `dir` first and then the other way. */
export function visibleRow(row: number, dir: 1 | -1, rowCount: number, hidden: ReadonlySet<number>): number {
  if (!hidden.has(row)) return row
  for (let r = row + dir; r >= 0 && r < rowCount; r += dir) if (!hidden.has(r)) return r
  for (let r = row - dir; r >= 0 && r < rowCount; r -= dir) if (!hidden.has(r)) return r
  return row
}

export function anyHiddenIn(range: CellRange, hidden: ReadonlySet<number>): boolean {
  if (hidden.size === 0) return false
  for (const r of hidden) if (r >= range.r1 && r <= range.r2) return true
  return false
}

/** Row offsets where hidden rows take no space. */
export function buildRowOffsets(
  count: number,
  sizes: Record<string, number>,
  fallback: number,
  hidden: ReadonlySet<number>,
): Float64Array {
  const out = new Float64Array(count + 1)
  for (let i = 0; i < count; i++) {
    const s = sizes[String(i)]
    out[i + 1] = out[i] + (hidden.has(i) ? 0 : typeof s === 'number' && s > 0 ? s : fallback)
  }
  return out
}
