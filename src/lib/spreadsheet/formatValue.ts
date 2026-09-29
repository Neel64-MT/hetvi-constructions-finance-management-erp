import type { CellFormat, CellValueInput } from '../../api/excelSheetTypes'
import { isError, serialToDate, type Value } from './formula'
import type { ClientCell } from './types'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

export interface ParsedInput {
  value: CellValueInput | null
  /** Format implied by the typed text (e.g. "12%" → percent). Applied only if the cell has no number format yet. */
  format?: CellFormat
}

const pad = (n: number, w = 2) => String(n).padStart(w, '0')

function isoDate(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1000 || y > 9999) return null
  const dt = new Date(Date.UTC(y, m - 1, d))
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null
  return `${y}-${pad(m)}-${pad(d)}`
}

/** Recognises dd/mm/yyyy, dd-mm-yyyy, yyyy-mm-dd and dd-mmm-yyyy (Indian day-first convention). */
export function parseDateText(text: string): string | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(text)
  if (m) return isoDate(Number(m[1]), Number(m[2]), Number(m[3]))
  m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text)
  if (m) return isoDate(Number(m[3]), Number(m[2]), Number(m[1]))
  m = /^(\d{1,2})[- ]([A-Za-z]{3})[- ](\d{4})$/.exec(text)
  if (m) {
    const month = MONTHS.findIndex((x) => x.toLowerCase() === m![2].toLowerCase())
    if (month >= 0) return isoDate(Number(m[3]), month + 1, Number(m[1]))
  }
  return null
}

const NUMBER_RE = /^[+-]?(\d{1,3}(,\d{2,3})+|\d+)?(\.\d+)?$/

/** Converts typed text into a typed cell value. Leading apostrophe forces text. */
export function parseInput(raw: string): ParsedInput {
  if (raw === '') return { value: null }
  if (raw.startsWith("'")) return { value: { type: 'text', v: raw.slice(1) } }
  if (raw.startsWith('=') && raw.length > 1) return { value: { type: 'formula', v: raw } }

  const text = raw.trim()
  const upper = text.toUpperCase()
  if (upper === 'TRUE' || upper === 'FALSE') return { value: { type: 'boolean', v: upper === 'TRUE' } }

  let body = text
  let format: CellFormat | undefined
  if (/^[₹$]/.test(body)) {
    body = body.slice(1).trim()
    format = { nf: 'currency' }
  } else if (body.endsWith('%')) {
    body = body.slice(0, -1).trim()
    format = { nf: 'percent' }
  }
  if (body !== '' && /\d/.test(body) && NUMBER_RE.test(body)) {
    let n = Number(body.replace(/,/g, ''))
    if (Number.isFinite(n)) {
      if (format?.nf === 'percent') n = n / 100
      if (format?.nf === 'percent' || format?.nf === 'currency') {
        const decimals = body.split('.')[1]?.length ?? 0
        if (decimals > 0) format = { ...format, dp: Math.min(decimals, 10) }
      }
      return { value: { type: 'number', v: n }, format }
    }
  }

  const date = parseDateText(text)
  if (date) return { value: { type: 'date', v: date }, format: { nf: 'date' } }

  return { value: { type: 'text', v: raw } }
}

function groupIndian(intPart: string): string {
  if (intPart.length <= 3) return intPart
  const last3 = intPart.slice(-3)
  const rest = intPart.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',')
  return `${rest},${last3}`
}

function fixed(n: number, dp: number, grouped: boolean): string {
  const s = Math.abs(n).toFixed(dp)
  const [i, f] = s.split('.')
  const body = (grouped ? groupIndian(i) : i) + (f ? `.${f}` : '')
  return n < 0 && Number(s) !== 0 ? `-${body}` : body
}

function generalNumber(n: number): string {
  if (Number.isInteger(n) && Math.abs(n) < 1e15) return String(n)
  const abs = Math.abs(n)
  if (abs !== 0 && (abs < 1e-9 || abs >= 1e15)) return n.toExponential(5).replace(/\.?0+e/, 'e')
  return String(Number(n.toPrecision(11)))
}

export function formatDate(d: Date, df: CellFormat['df'] = 'dd/mm/yyyy', withTime = false): string {
  if (Number.isNaN(d.getTime())) return '#VALUE!'
  const y = d.getUTCFullYear()
  const m = d.getUTCMonth() + 1
  const day = d.getUTCDate()
  let out: string
  switch (df) {
    case 'mm/dd/yyyy':
      out = `${pad(m)}/${pad(day)}/${y}`
      break
    case 'yyyy-mm-dd':
      out = `${y}-${pad(m)}-${pad(day)}`
      break
    case 'dd-mmm-yyyy':
      out = `${pad(day)}-${MONTHS[m - 1]}-${y}`
      break
    default:
      out = `${pad(day)}/${pad(m)}/${y}`
  }
  if (withTime) out += ` ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
  return out
}

export function formatNumber(n: number, format: CellFormat | null | undefined): string {
  const nf = format?.nf ?? 'general'
  switch (nf) {
    case 'number':
      return fixed(n, format?.dp ?? 0, true)
    case 'decimal':
      return fixed(n, format?.dp ?? 2, true)
    case 'currency':
      return `${n < 0 ? '-' : ''}₹${fixed(Math.abs(n), format?.dp ?? 2, true)}`
    case 'percent':
      return `${fixed(n * 100, format?.dp ?? 0, false)}%`
    case 'date':
      return formatDate(serialToDate(n), format?.df)
    case 'datetime':
      return formatDate(serialToDate(n), format?.df, true)
    default:
      return format?.dp !== undefined ? fixed(n, format.dp, false) : generalNumber(n)
  }
}

/** Text rendered in the grid for a cell's computed value. */
export function displayText(value: Value, cell: ClientCell | undefined): string {
  if (value === null || value === undefined) return ''
  if (isError(value)) return value.code
  const format = cell?.format
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE'
  if (typeof value === 'number') {
    if (cell?.type === 'date' && (!format?.nf || format.nf === 'general')) {
      return formatDate(serialToDate(value), format?.df)
    }
    return formatNumber(value, format)
  }
  return value
}

/** Text placed in the editor / formula bar when editing a cell. */
export function editText(cell: ClientCell | undefined): string {
  if (!cell || cell.type === null || cell.v === null) return ''
  switch (cell.type) {
    case 'boolean':
      return cell.v ? 'TRUE' : 'FALSE'
    case 'date': {
      const d = new Date(String(cell.v))
      return Number.isNaN(d.getTime()) ? String(cell.v) : formatDate(d, cell.format?.df)
    }
    case 'number':
      return String(cell.v)
    case 'text': {
      const s = String(cell.v)
      const reparsed = parseInput(s).value
      return reparsed && reparsed.type !== 'text' ? `'${s}` : s
    }
    default:
      return String(cell.v)
  }
}

/** Plain text used when copying a cell to the system clipboard. */
export function copyText(value: Value, cell: ClientCell | undefined): string {
  return displayText(value, cell)
}
