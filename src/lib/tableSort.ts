export type SortOrder = 'asc' | 'desc'

export function compareSortValues(a: unknown, b: unknown, order: SortOrder): number {
  const dir = order === 'asc' ? 1 : -1
  if (a == null && b == null) return 0
  if (a == null || a === '') return 1
  if (b == null || b === '') return -1
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * dir
  return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true }) * dir
}

export function sortRowsByColumn<T>(
  rows: T[],
  sortValue: (row: T) => string | number | null | undefined,
  order: SortOrder,
): T[] {
  return rows.slice().sort((a, b) => compareSortValues(sortValue(a), sortValue(b), order))
}
