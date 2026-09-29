import type { CellValueInput } from '../../api/excelSheetTypes'
import type { CellRange } from './address'
import { translateFormula } from './formula'
import { valueInputOf, type ClientCell } from './types'

/**
 * Top-left corners where a copied block of `rows`×`cols` lands. When the selection is an
 * exact multiple of the block it is tiled (like Excel); otherwise it is pasted once.
 */
export function pasteOrigins(rows: number, cols: number, sel: CellRange): { row: number; col: number }[] {
  const selRows = sel.r2 - sel.r1 + 1
  const selCols = sel.c2 - sel.c1 + 1
  if (rows === 0 || cols === 0) return []
  const tile = (selRows > rows || selCols > cols) && selRows % rows === 0 && selCols % cols === 0
  if (!tile) return [{ row: sel.r1, col: sel.c1 }]
  const out: { row: number; col: number }[] = []
  for (let r = sel.r1; r <= sel.r2; r += rows) for (let c = sel.c1; c <= sel.c2; c += cols) out.push({ row: r, col: c })
  return out
}

/** Value to write when pasting an in-app copied cell `dRow`/`dCol` away from its source. */
export function shiftedValue(cell: ClientCell | null, dRow: number, dCol: number): CellValueInput | null {
  const value = valueInputOf(cell ?? undefined)
  if (value?.type !== 'formula') return value
  return { type: 'formula', v: translateFormula(value.v, dRow, dCol) }
}

/** Serializes a 2-D block as tab-separated text (Excel / Google Sheets compatible). */
export function toTSV(rows: string[][]): string {
  return rows
    .map((row) =>
      row.map((v) => (/[\t\n\r"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v)).join('\t'),
    )
    .join('\n')
}

/** Parses tab-separated clipboard text, honouring quoted fields with embedded tabs/newlines. */
export function parseTSV(text: string): string[][] {
  const input = text.replace(/\r\n?/g, '\n').replace(/\n$/, '')
  if (input === '') return []
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let i = 0
  let quoted = false
  while (i < input.length) {
    const ch = input[i]
    if (quoted) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i += 2
          continue
        }
        quoted = false
        i++
        continue
      }
      field += ch
      i++
      continue
    }
    if (ch === '"' && field === '') {
      quoted = true
      i++
      continue
    }
    if (ch === '\t') {
      row.push(field)
      field = ''
    } else if (ch === '\n') {
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += ch
    }
    i++
  }
  row.push(field)
  rows.push(row)
  return rows
}

/** In-app clipboard: keeps raw cells so formulas and formats survive copy/paste. */
export interface InternalClipboard {
  source: CellRange
  cells: (ClientCell | null)[][]
  text: string
  cut: boolean
  sheetId: string
}
