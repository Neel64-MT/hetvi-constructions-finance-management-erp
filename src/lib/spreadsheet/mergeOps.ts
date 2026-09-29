import type { CellAddress, CellRange } from './address'
import { mergeAt, rangeArea, rangesOverlap } from './sheetRules'
import type { Selection } from './types'

export type MergeMode = 'all' | 'horizontal' | 'vertical'

/** Grows the range until every merge it touches lies fully inside it. */
export function expandToMerges(range: CellRange, merges: CellRange[]): CellRange {
  if (merges.length === 0) return range
  let r = range
  for (let changed = true; changed; ) {
    changed = false
    for (const m of merges) {
      if (!rangesOverlap(r, m)) continue
      if (m.r1 < r.r1 || m.c1 < r.c1 || m.r2 > r.r2 || m.c2 > r.c2) {
        r = { r1: Math.min(r.r1, m.r1), c1: Math.min(r.c1, m.c1), r2: Math.max(r.r2, m.r2), c2: Math.max(r.c2, m.c2) }
        changed = true
      }
    }
  }
  return r
}

/** Moves a selection anchor that lands inside a merge to the merge's top-left cell. */
export function snapSelection(sel: Selection, merges: CellRange[]): Selection {
  const m = mergeAt(merges, sel.anchor.row, sel.anchor.col)
  if (!m || (m.r1 === sel.anchor.row && m.c1 === sel.anchor.col)) return sel
  const anchor = { row: m.r1, col: m.c1 }
  const collapsed = sel.focus.row === sel.anchor.row && sel.focus.col === sel.anchor.col
  return { anchor, focus: collapsed ? anchor : sel.focus }
}

/** The cell one step away, jumping past the far edge of the merge the start cell belongs to. */
export function stepOver(row: number, col: number, dRow: number, dCol: number, merges: CellRange[]): CellAddress {
  const m = mergeAt(merges, row, col)
  if (m) {
    if (dRow > 0) row = m.r2
    else if (dRow < 0) row = m.r1
    if (dCol > 0) col = m.c2
    else if (dCol < 0) col = m.c1
  }
  return { row: row + dRow, col: col + dCol }
}

/** Merges produced by "Merge all", "Merge horizontally" (one per row) or "Merge vertically" (one per column). */
export function mergePieces(range: CellRange, mode: MergeMode): CellRange[] {
  if (mode === 'all') return rangeArea(range) > 1 ? [range] : []
  const out: CellRange[] = []
  if (mode === 'horizontal') {
    if (range.c1 === range.c2) return out
    for (let r = range.r1; r <= range.r2; r++) out.push({ r1: r, c1: range.c1, r2: r, c2: range.c2 })
  } else {
    if (range.r1 === range.r2) return out
    for (let c = range.c1; c <= range.c2; c++) out.push({ r1: range.r1, c1: c, r2: range.r2, c2: c })
  }
  return out
}

/** Merges after merging `range`: existing merges it touches are replaced. */
export function applyMerge(merges: CellRange[], range: CellRange, mode: MergeMode): CellRange[] {
  return [...merges.filter((m) => !rangesOverlap(m, range)), ...mergePieces(range, mode)]
}

export function removeMerges(merges: CellRange[], range: CellRange): CellRange[] {
  return merges.filter((m) => !rangesOverlap(m, range))
}

export function crossesFrozen(range: CellRange, frozenRows: number, frozenCols: number): boolean {
  return (
    (frozenRows > 0 && range.r1 < frozenRows && range.r2 >= frozenRows) ||
    (frozenCols > 0 && range.c1 < frozenCols && range.c2 >= frozenCols)
  )
}

/** Whether the cell is hidden under a merge (inside it but not its top-left cell). */
export function isCovered(merges: CellRange[], row: number, col: number): boolean {
  const m = mergeAt(merges, row, col)
  return !!m && (m.r1 !== row || m.c1 !== col)
}
