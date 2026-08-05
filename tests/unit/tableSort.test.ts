import { describe, expect, it } from 'vitest'
import { compareSortValues, sortRowsByColumn } from '../../src/lib/tableSort'

describe('tableSort', () => {
  it('sorts strings case-insensitively', () => {
    const rows = [{ name: 'Beta' }, { name: 'alpha' }, { name: 'Gamma' }]
    const sorted = sortRowsByColumn(rows, (r) => r.name, 'asc')
    expect(sorted.map((r) => r.name)).toEqual(['alpha', 'Beta', 'Gamma'])
  })

  it('sorts dates descending', () => {
    const rows = [{ date: '2026-01-01' }, { date: '2026-03-01' }, { date: '2026-02-01' }]
    const sorted = sortRowsByColumn(rows, (r) => r.date, 'desc')
    expect(sorted.map((r) => r.date)).toEqual(['2026-03-01', '2026-02-01', '2026-01-01'])
  })

  it('places empty values last when ascending', () => {
    expect(compareSortValues('', 'Site A', 'asc')).toBeGreaterThan(0)
    expect(compareSortValues(null, 'Site A', 'asc')).toBeGreaterThan(0)
  })
})
