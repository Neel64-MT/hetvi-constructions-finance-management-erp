import type { BorderLine, CellFormat } from '../../api/excelSheetTypes'
import type { CellRange } from './address'
import { cleanFormat } from './types'

export type BorderMode = 'all' | 'outer' | 'inner' | 'top' | 'bottom' | 'left' | 'right' | 'none'

/** Format patch for one cell of `range` when applying a border preset. */
export function withBorders(
  current: CellFormat | null,
  mode: BorderMode,
  range: CellRange,
  row: number,
  col: number,
  line: BorderLine = { s: 'thin' },
): CellFormat | null {
  const base: CellFormat = { ...(current ?? {}) }
  if (mode === 'none') {
    delete base.bd
    return cleanFormat(base)
  }
  const bd = { ...(base.bd ?? {}) }
  const sides: ('t' | 'r' | 'b' | 'l')[] = []
  switch (mode) {
    case 'all':
      sides.push('t', 'r', 'b', 'l')
      break
    case 'outer':
      if (row === range.r1) sides.push('t')
      if (row === range.r2) sides.push('b')
      if (col === range.c1) sides.push('l')
      if (col === range.c2) sides.push('r')
      break
    case 'inner':
      if (row < range.r2) sides.push('b')
      if (col < range.c2) sides.push('r')
      break
    case 'top':
      if (row === range.r1) sides.push('t')
      break
    case 'bottom':
      if (row === range.r2) sides.push('b')
      break
    case 'left':
      if (col === range.c1) sides.push('l')
      break
    case 'right':
      if (col === range.c2) sides.push('r')
      break
  }
  if (sides.length === 0) return cleanFormat(current)
  for (const s of sides) bd[s] = line
  return cleanFormat({ ...base, bd })
}

/** Returns `current` with `patch` applied (undefined/false values remove the key). */
export function patchFormat(current: CellFormat | null, patch: Partial<CellFormat>): CellFormat | null {
  const next: Record<string, unknown> = { ...(current ?? {}) }
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined || v === false || v === null) delete next[k]
    else next[k] = v
  }
  return cleanFormat(next as CellFormat)
}

export function defaultDecimals(format: CellFormat | null | undefined): number {
  if (format?.dp !== undefined) return format.dp
  switch (format?.nf) {
    case 'decimal':
    case 'currency':
      return 2
    default:
      return 0
  }
}

export const sameFormat = (a: CellFormat | null | undefined, b: CellFormat | null | undefined) =>
  JSON.stringify(cleanFormat(a)) === JSON.stringify(cleanFormat(b))
