import { describe, expect, it } from 'vitest'
import {
  anyHiddenIn,
  buildRowOffsets,
  chooseValues,
  detectRegion,
  distinctValues,
  hiddenRowsFor,
  valueShown,
  visibleRow,
  withColumn,
} from '../../src/lib/spreadsheet/filterOps'
import { indexAt } from '../../src/lib/spreadsheet/gridMetrics'
import { SheetStore } from '../../src/lib/spreadsheet/sheetStore'
import type { SheetFilter } from '../../src/lib/spreadsheet/sheetRules'

function storeWith(rows: (string | number | null)[][]): SheetStore {
  const store = new SheetStore()
  const cells = rows.flatMap((row, r) =>
    row.flatMap((v, c) =>
      v === null ? [] : [{ row: r, col: c, type: typeof v === 'number' ? ('number' as const) : ('text' as const), v, format: null, version: 1 }],
    ),
  )
  store.applyServerCells(cells)
  return store
}

const data = () =>
  storeWith([
    ['Status', 'Amount'],
    ['Open', 50],
    ['Closed', 150],
    ['Open', 250],
    [null, 10],
    ['Pending', 400],
  ])

const range = { r1: 0, c1: 0, r2: 5, c2: 1 }

describe('filter rows', () => {
  it('hides rows failing any filtered column, never the header', () => {
    const f: SheetFilter = { range, columns: [{ col: 0, hidden: ['Closed'] }, { col: 1, condition: { type: 'gt', a: '100' } }] }
    expect([...hiddenRowsFor(f, data())].sort()).toEqual([1, 2, 4])
    expect([...hiddenRowsFor(f, data(), 1)]).toEqual([2])
    expect(hiddenRowsFor({ range, columns: [] }, data()).size).toBe(0)
  })

  it('treats blanks as the empty value and lists distinct values with counts', () => {
    const f: SheetFilter = { range, columns: [{ col: 0, visible: ['Open', ''] }] }
    expect([...hiddenRowsFor(f, data())].sort()).toEqual([2, 5])
    expect(distinctValues(f, data(), 0)).toEqual([
      { key: 'Closed', count: 1 },
      { key: 'Open', count: 2 },
      { key: 'Pending', count: 1 },
      { key: '', count: 1 },
    ])
    expect(distinctValues(f, data(), 1, new Set([1, 2])).map((v) => v.key)).toEqual(['10', '250', '400'])
  })

  it('keeps unlisted values and prefers hidden lists', () => {
    const column = { col: 0, hidden: ['Pending'] }
    const universe = ['Closed', 'Open', 'Pending', '']
    expect(chooseValues(column, universe, new Set(['Closed', 'Open', '']), new Set(['Closed']))).toEqual({
      hidden: ['Closed', 'Pending'],
    })
    expect(chooseValues(column, universe, new Set(universe), new Set())).toEqual({})
    expect(chooseValues({ col: 0, visible: ['Open'] }, universe, new Set(['Closed']), new Set())).toEqual({
      hidden: ['Pending', ''],
    })
    const many = Array.from({ length: 2100 }, (_, i) => `v${i}`)
    expect(chooseValues(undefined, many, new Set(many), new Set(many.slice(1)))).toEqual({ visible: ['v0'] })
    expect(chooseValues(undefined, [...many, ...many.map((v) => `${v}x`)], new Set(many), new Set(many))).toBeNull()
    expect(valueShown({ col: 0, visible: ['a'] }, 'b')).toBe(false)
  })

  it('adds, replaces and drops filter columns', () => {
    const f: SheetFilter = { range, columns: [{ col: 1, hidden: ['x'] }] }
    expect(withColumn(f, { col: 0, condition: { type: 'notEmpty' } }).columns.map((c) => c.col)).toEqual([0, 1])
    expect(withColumn(f, { col: 1 }).columns).toEqual([])
  })
})

describe('filter geometry', () => {
  it('detects the data region around a cell', () => {
    const store = storeWith([
      [null, null, null, null],
      [null, 'A', 'B', null],
      [null, 1, null, null],
      [null, null, 3, null],
      [null, null, null, null],
      ['far', null, null, null],
    ])
    expect(detectRegion(store, 2, 1, 100, 26)).toEqual({ r1: 1, c1: 1, r2: 3, c2: 2 })
    expect(detectRegion(store, 5, 3, 100, 26)).toEqual({ r1: 5, c1: 3, r2: 5, c2: 3 })
  })

  it('gives hidden rows no height and skips them when moving', () => {
    const hidden = new Set([2, 3])
    const y = buildRowOffsets(6, { 1: 30 }, 24, hidden)
    expect([...y]).toEqual([0, 24, 54, 54, 54, 78, 102])
    expect(indexAt(y, 54)).toBe(4)
    expect(indexAt(y, 60)).toBe(4)
    expect(visibleRow(2, 1, 6, hidden)).toBe(4)
    expect(visibleRow(3, -1, 6, hidden)).toBe(1)
    expect(visibleRow(5, 1, 6, new Set([5]))).toBe(4)
    expect(anyHiddenIn({ r1: 0, c1: 0, r2: 1, c2: 0 }, hidden)).toBe(false)
    expect(anyHiddenIn({ r1: 3, c1: 0, r2: 9, c2: 0 }, hidden)).toBe(true)
  })
})
