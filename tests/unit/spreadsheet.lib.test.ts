import { describe, expect, it } from 'vitest'
import { columnToLetters, lettersToColumn, parseRange, rangeToA1, toA1 } from '../../src/lib/spreadsheet/address'
import { ChangeQueue } from '../../src/lib/spreadsheet/changeQueue'
import { parseTSV, pasteOrigins, shiftedValue, toTSV } from '../../src/lib/spreadsheet/clipboard'
import { displayText, editText, formatNumber, parseDateText, parseInput } from '../../src/lib/spreadsheet/formatValue'
import { FormulaError } from '../../src/lib/spreadsheet/formula'
import { UndoStack } from '../../src/lib/spreadsheet/history'
import { SheetStore } from '../../src/lib/spreadsheet/sheetStore'
import type { ClientCell } from '../../src/lib/spreadsheet/types'

const cell = (partial: Partial<ClientCell>): ClientCell => ({ type: null, v: null, format: null, version: 1, ...partial })

describe('address helpers', () => {
  it('converts between columns and letters', () => {
    expect(columnToLetters(0)).toBe('A')
    expect(columnToLetters(25)).toBe('Z')
    expect(columnToLetters(26)).toBe('AA')
    expect(lettersToColumn('AB')).toBe(27)
    expect(lettersToColumn('1A')).toBe(-1)
    expect(toA1(9, 2)).toBe('C10')
  })

  it('parses and prints ranges', () => {
    expect(parseRange('C3:A1')).toEqual({ r1: 0, c1: 0, r2: 2, c2: 2 })
    expect(rangeToA1({ r1: 0, c1: 0, r2: 0, c2: 0 })).toBe('A1')
    expect(parseRange('A1:B')).toBeNull()
  })
})

describe('parseInput', () => {
  it('detects types', () => {
    expect(parseInput('').value).toBeNull()
    expect(parseInput('42').value).toEqual({ type: 'number', v: 42 })
    expect(parseInput('-1,23,456.5').value).toEqual({ type: 'number', v: -123456.5 })
    expect(parseInput('true').value).toEqual({ type: 'boolean', v: true })
    expect(parseInput('=SUM(A1:A3)').value).toEqual({ type: 'formula', v: '=SUM(A1:A3)' })
    expect(parseInput('hello').value).toEqual({ type: 'text', v: 'hello' })
    expect(parseInput("'123").value).toEqual({ type: 'text', v: '123' })
    expect(parseInput('=').value).toEqual({ type: 'text', v: '=' })
  })

  it('infers percent, currency and dates', () => {
    expect(parseInput('12.5%')).toEqual({ value: { type: 'number', v: 0.125 }, format: { nf: 'percent', dp: 1 } })
    expect(parseInput('₹1,200')).toEqual({ value: { type: 'number', v: 1200 }, format: { nf: 'currency' } })
    expect(parseInput('05/01/2026')).toEqual({ value: { type: 'date', v: '2026-01-05' }, format: { nf: 'date' } })
    expect(parseDateText('31/02/2026')).toBeNull()
    expect(parseDateText('07-Mar-2025')).toBe('2025-03-07')
  })
})

describe('display formatting', () => {
  it('formats numbers', () => {
    expect(formatNumber(1234567.891, { nf: 'decimal' })).toBe('12,34,567.89')
    expect(formatNumber(-50, { nf: 'currency' })).toBe('-₹50.00')
    expect(formatNumber(0.256, { nf: 'percent', dp: 1 })).toBe('25.6%')
    expect(formatNumber(0.1 + 0.2, null)).toBe('0.3')
  })

  it('renders values, errors, booleans and dates', () => {
    expect(displayText(new FormulaError('#DIV/0!'), undefined)).toBe('#DIV/0!')
    expect(displayText(true, undefined)).toBe('TRUE')
    expect(displayText(46027, cell({ type: 'date', v: '2026-01-05' }))).toBe('05/01/2026')
    expect(displayText(null, undefined)).toBe('')
  })

  it('produces editable text', () => {
    expect(editText(cell({ type: 'formula', v: '=A1+1' }))).toBe('=A1+1')
    expect(editText(cell({ type: 'text', v: '123' }))).toBe("'123")
    expect(editText(cell({ type: 'date', v: '2026-01-05T00:00:00.000Z' }))).toBe('05/01/2026')
    expect(editText(undefined)).toBe('')
  })
})

describe('clipboard', () => {
  it('round-trips TSV with quoting', () => {
    const rows = [['a', 'b\tc'], ['line1\nline2', 'say "hi"']]
    expect(parseTSV(toTSV(rows))).toEqual(rows)
    expect(parseTSV('1\t2\r\n3\t4\r\n')).toEqual([['1', '2'], ['3', '4']])
    expect(parseTSV('')).toEqual([])
  })

  it('tiles pastes when the selection is a multiple of the block', () => {
    expect(pasteOrigins(1, 1, { r1: 0, c1: 0, r2: 1, c2: 1 })).toHaveLength(4)
    expect(pasteOrigins(2, 1, { r1: 5, c1: 5, r2: 7, c2: 5 })).toEqual([{ row: 5, col: 5 }])
  })

  it('shifts relative formula references', () => {
    expect(shiftedValue(cell({ type: 'formula', v: '=A1+$B$1' }), 1, 1)).toEqual({ type: 'formula', v: '=B2+$B$1' })
    expect(shiftedValue(cell({ type: 'number', v: 3 }), 4, 4)).toEqual({ type: 'number', v: 3 })
  })
})

describe('SheetStore', () => {
  it('evaluates formulas over local cells and keeps base versions', () => {
    const store = new SheetStore()
    store.applyServerCells([
      { row: 0, col: 0, type: 'number', v: 2, format: null, version: 3 },
      { row: 1, col: 0, type: 'formula', v: '=A1*10', format: null, version: 4 },
    ])
    expect(store.computed(1, 0)).toBe(20)
    store.setLocal(0, 0, { value: { type: 'number', v: 5 } })
    expect(store.computed(1, 0)).toBe(50)
    expect(store.version(0, 0)).toBe(3)
    store.setLocal(0, 0, { value: null })
    expect(store.get(0, 0)).toMatchObject({ type: null, version: 3 })
    store.applyVersions([{ row: 0, col: 0, version: 0 }])
    expect(store.get(0, 0)).toBeUndefined()
  })

  it('does not let stale or pending server copies overwrite local state', () => {
    const store = new SheetStore()
    store.applyServerCells([{ row: 0, col: 0, type: 'text', v: 'new', format: null, version: 5 }])
    store.applyServerCells([{ row: 0, col: 0, type: 'text', v: 'old', format: null, version: 2 }])
    expect(store.get(0, 0)?.v).toBe('new')
    store.applyServerCells([{ row: 0, col: 0, type: 'text', v: 'theirs', format: null, version: 6 }], () => true)
    expect(store.get(0, 0)?.v).toBe('new')
  })

  it('emits one tick per batch', () => {
    const store = new SheetStore()
    let ticks = 0
    store.subscribe(() => ticks++)
    store.batch(() => {
      store.setLocal(0, 0, { value: { type: 'number', v: 1 } })
      store.setLocal(0, 1, { value: { type: 'number', v: 2 } })
    })
    expect(ticks).toBe(1)
  })
})

describe('ChangeQueue', () => {
  it('coalesces edits and sends one batch at a time', () => {
    const q = new ChangeQueue()
    q.enqueue({ row: 0, col: 0, value: { type: 'text', v: 'a' } })
    q.enqueue({ row: 0, col: 0, format: { b: true } })
    q.enqueue({ row: 0, col: 0, value: { type: 'text', v: 'b' } })
    let n = 0
    const batch = q.take(() => 7, () => `id-${++n}`)!
    expect(batch.changes).toEqual([{ row: 0, col: 0, baseVersion: 7, value: { type: 'text', v: 'b' }, format: { b: true } }])
    expect(q.take(() => 0, () => 'x')).toBeNull()
    expect(q.has(0, 0)).toBe(true)
    q.ack()
    expect(q.idle).toBe(true)
  })

  it('keeps the batch id for retries and layers newer edits on requeue', () => {
    const q = new ChangeQueue()
    q.enqueue({ row: 1, col: 1, value: { type: 'number', v: 1 }, format: { i: true } })
    const batch = q.take(() => 0, () => 'b1')!
    expect(q.current()?.clientBatchId).toBe(batch.clientBatchId)
    q.enqueue({ row: 1, col: 1, value: { type: 'number', v: 2 } })
    q.requeueInFlight()
    const next = q.take(() => 3, () => 'b2')!
    expect(next.changes[0]).toEqual({ row: 1, col: 1, baseVersion: 3, value: { type: 'number', v: 2 }, format: { i: true } })
  })

  it('limits batch size', () => {
    const q = new ChangeQueue()
    for (let i = 0; i < 5; i++) q.enqueue({ row: i, col: 0, value: null })
    expect(q.take(() => 0, () => 'x', 2)!.changes).toHaveLength(2)
    expect(q.pendingCount).toBe(3)
  })
})

describe('UndoStack', () => {
  it('supports undo/redo and clears redo on new edits', () => {
    const s = new UndoStack(2)
    const sel = { r1: 0, c1: 0, r2: 0, c2: 0 }
    const entry = (v: number) => ({
      selection: sel,
      changes: [{ row: 0, col: 0, before: { value: null, format: null }, after: { value: { type: 'number' as const, v }, format: null } }],
    })
    s.push(entry(1))
    s.push(entry(2))
    s.push(entry(3))
    expect(s.undo()?.changes[0].after.value).toEqual({ type: 'number', v: 3 })
    expect(s.undo()?.changes[0].after.value).toEqual({ type: 'number', v: 2 })
    expect(s.undo()).toBeNull()
    expect(s.canRedo).toBe(true)
    s.push(entry(4))
    expect(s.canRedo).toBe(false)
  })
})
