import type { CellDto, CellFormat, CellValueInput, SpreadsheetCellType } from '../../api/excelSheetTypes'
import { normalizeRange, type CellAddress, type CellRange } from './address'

/** A cell as held by the editor. `version` is the server version this copy is based on. */
export interface ClientCell {
  type: SpreadsheetCellType | null
  v: string | number | boolean | null
  format: CellFormat | null
  version: number
}

export interface Selection {
  anchor: CellAddress
  focus: CellAddress
}

export const cellKey = (row: number, col: number) => `${row}:${col}`

export function selectionRange(sel: Selection): CellRange {
  return normalizeRange({ r1: sel.anchor.row, c1: sel.anchor.col, r2: sel.focus.row, c2: sel.focus.col })
}

export function inRange(r: CellRange, row: number, col: number): boolean {
  return row >= r.r1 && row <= r.r2 && col >= r.c1 && col <= r.c2
}

export function fromDto(dto: CellDto): ClientCell {
  return { type: dto.type, v: dto.v, format: dto.format, version: dto.version }
}

export function hasFormat(format: CellFormat | null | undefined): boolean {
  return !!format && Object.keys(format).length > 0
}

export function isBlankCell(cell: ClientCell | undefined): boolean {
  return !cell || (cell.type === null && !hasFormat(cell.format))
}

/** The value payload the API expects for this cell (null = empty). */
export function valueInputOf(cell: ClientCell | undefined): CellValueInput | null {
  if (!cell || cell.type === null || cell.v === null) return null
  switch (cell.type) {
    case 'text':
    case 'error':
      return { type: 'text', v: String(cell.v) }
    case 'number':
      return { type: 'number', v: Number(cell.v) }
    case 'boolean':
      return { type: 'boolean', v: Boolean(cell.v) }
    case 'date':
      return { type: 'date', v: String(cell.v) }
    case 'formula':
      return { type: 'formula', v: String(cell.v) }
  }
}

/** Drops falsy flags so formats compare and serialize compactly. */
export function cleanFormat(format: CellFormat | null | undefined): CellFormat | null {
  if (!format) return null
  const entries = Object.entries(format).filter(([, v]) => v !== undefined && v !== null && v !== false)
  return entries.length ? (Object.fromEntries(entries) as CellFormat) : null
}
