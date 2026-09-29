import { describe, expect, it } from 'vitest'
import type { CellRange } from '../../src/lib/spreadsheet/address'
import { checkRuleValue, cleanOptions, clearRules, optionValue, upsertRule } from '../../src/lib/spreadsheet/dropdownOps'
import {
  applyMerge,
  crossesFrozen,
  expandToMerges,
  isCovered,
  mergePieces,
  removeMerges,
  snapSelection,
  stepOver,
} from '../../src/lib/spreadsheet/mergeOps'
import { findOverlap, readRules, shiftMerges, type DropdownRule } from '../../src/lib/spreadsheet/sheetRules'

const R = (r1: number, c1: number, r2: number, c2: number): CellRange => ({ r1, c1, r2, c2 })
const rule = (over: Partial<DropdownRule> = {}): DropdownRule => ({
  id: 'r1',
  range: R(0, 0, 9, 0),
  type: 'list',
  options: [{ value: 'Open', color: '#c6dafc' }, { value: 'Closed' }, { value: '10' }],
  strict: true,
  ...over,
})

describe('merge geometry', () => {
  const merges = [R(0, 0, 1, 1), R(1, 2, 3, 2)]

  it('expands a range until it contains every merge it touches (chained)', () => {
    expect(expandToMerges(R(0, 0, 0, 0), merges)).toEqual(R(0, 0, 1, 1))
    expect(expandToMerges(R(1, 1, 1, 2), merges)).toEqual(R(0, 0, 3, 2))
    expect(expandToMerges(R(5, 5, 6, 6), merges)).toEqual(R(5, 5, 6, 6))
  })

  it('snaps an anchor inside a merge to its top-left cell', () => {
    expect(snapSelection({ anchor: { row: 1, col: 1 }, focus: { row: 1, col: 1 } }, merges)).toEqual({
      anchor: { row: 0, col: 0 },
      focus: { row: 0, col: 0 },
    })
    const sel = { anchor: { row: 1, col: 1 }, focus: { row: 4, col: 4 } }
    expect(snapSelection(sel, merges)).toEqual({ anchor: { row: 0, col: 0 }, focus: { row: 4, col: 4 } })
    const outside = { anchor: { row: 5, col: 0 }, focus: { row: 5, col: 0 } }
    expect(snapSelection(outside, merges)).toBe(outside)
  })

  it('steps past the far edge of a merge', () => {
    expect(stepOver(0, 0, 0, 1, merges)).toEqual({ row: 0, col: 2 })
    expect(stepOver(0, 0, 1, 0, merges)).toEqual({ row: 2, col: 0 })
    expect(stepOver(0, 0, -1, 0, merges)).toEqual({ row: -1, col: 0 })
    expect(stepOver(5, 5, 1, 0, merges)).toEqual({ row: 6, col: 5 })
  })

  it('splits ranges for merge all / horizontally / vertically', () => {
    expect(mergePieces(R(0, 0, 1, 2), 'all')).toEqual([R(0, 0, 1, 2)])
    expect(mergePieces(R(0, 0, 0, 0), 'all')).toEqual([])
    expect(mergePieces(R(0, 0, 1, 2), 'horizontal')).toEqual([R(0, 0, 0, 2), R(1, 0, 1, 2)])
    expect(mergePieces(R(0, 0, 3, 0), 'horizontal')).toEqual([])
    expect(mergePieces(R(0, 0, 1, 2), 'vertical')).toEqual([R(0, 0, 1, 0), R(0, 1, 1, 1), R(0, 2, 1, 2)])
  })

  it('replaces merges inside the target range and never produces overlaps', () => {
    const next = applyMerge(merges, R(0, 0, 3, 2), 'all')
    expect(next).toEqual([R(0, 0, 3, 2)])
    const side = applyMerge(merges, R(5, 0, 5, 3), 'all')
    expect(side).toHaveLength(3)
    expect(findOverlap(side)).toBeNull()
    expect(removeMerges(merges, R(2, 2, 2, 2))).toEqual([R(0, 0, 1, 1)])
  })

  it('detects hidden cells and frozen-pane crossings', () => {
    expect(isCovered(merges, 0, 0)).toBe(false)
    expect(isCovered(merges, 1, 1)).toBe(true)
    expect(isCovered(merges, 9, 9)).toBe(false)
    expect(crossesFrozen(R(0, 0, 2, 0), 1, 0)).toBe(true)
    expect(crossesFrozen(R(1, 0, 2, 0), 1, 0)).toBe(false)
    expect(crossesFrozen(R(0, 0, 0, 3), 0, 2)).toBe(true)
    expect(crossesFrozen(R(0, 0, 5, 5), 0, 0)).toBe(false)
  })

  it('shifts merges like the server when rows are deleted', () => {
    expect(shiftMerges([R(2, 0, 3, 1)], { axis: 'row', kind: 'delete', index: 2, count: 1 })).toEqual([R(2, 0, 2, 1)])
    expect(shiftMerges([R(2, 0, 3, 0)], { axis: 'row', kind: 'delete', index: 2, count: 1 })).toEqual([])
  })
})

describe('dropdown values', () => {
  it('normalizes case-insensitive matches to the exact option', () => {
    expect(checkRuleValue(rule(), { type: 'text', v: 'open' })).toEqual({ ok: true, value: { type: 'text', v: 'Open' } })
    expect(checkRuleValue(rule(), { type: 'text', v: 'Open' })).toEqual({ ok: true, value: { type: 'text', v: 'Open' } })
    expect(checkRuleValue(rule(), { type: 'number', v: 10 })).toEqual({ ok: true, value: { type: 'number', v: 10 } })
  })

  it('rejects unknown values only for strict rules; blanks and formulas always pass', () => {
    expect(checkRuleValue(rule(), { type: 'text', v: 'Maybe' })).toEqual({ ok: false })
    expect(checkRuleValue(rule({ strict: false }), { type: 'text', v: 'Maybe' }).ok).toBe(true)
    expect(checkRuleValue(rule(), null).ok).toBe(true)
    expect(checkRuleValue(rule(), { type: 'formula', v: '=A1' }).ok).toBe(true)
  })

  it('stores numeric and boolean options typed when they print back identically', () => {
    expect(optionValue('10')).toEqual({ type: 'number', v: 10 })
    expect(optionValue('10.50')).toEqual({ type: 'text', v: '10.50' })
    expect(optionValue('1,000')).toEqual({ type: 'text', v: '1,000' })
    expect(optionValue('TRUE')).toEqual({ type: 'boolean', v: true })
    expect(optionValue('=SUM(A1)')).toEqual({ type: 'text', v: '=SUM(A1)' })
  })

  it('splits other rules when a new rule takes over part of their range', () => {
    const base = rule({ id: 'a', range: R(0, 0, 9, 0) })
    const next = upsertRule([base], rule({ id: 'b', range: R(3, 0, 4, 0) }))
    expect(next.map((r) => r.range)).toEqual([R(0, 0, 2, 0), R(5, 0, 9, 0), R(3, 0, 4, 0)])
    expect(new Set(next.map((r) => r.id)).size).toBe(3)
    expect(findOverlap(next.map((r) => r.range))).toBeNull()
  })

  it('replaces a rule with the same id and clears ranges', () => {
    const a = rule({ id: 'a', range: R(0, 0, 9, 0) })
    expect(upsertRule([a], rule({ id: 'a', range: R(0, 1, 0, 1) }))).toEqual([rule({ id: 'a', range: R(0, 1, 0, 1) })])
    expect(clearRules([a], R(0, 0, 9, 0))).toEqual([])
    expect(clearRules([a], R(20, 0, 30, 0))).toEqual([a])
  })

  it('cleans option lists', () => {
    expect(cleanOptions([{ value: ' A ' }, { value: 'a' }, { value: '' }, { value: 'B', color: '#fce8b2' }])).toEqual([
      { value: 'A' },
      { value: 'B', color: '#fce8b2' },
    ])
  })

  it('reads stored rules defensively', () => {
    expect(readRules([{ id: 'x', range: R(0, 0, 0, 0), options: [{ value: 'A' }, { bad: 1 }], strict: 'yes' }, null, 5])).toEqual([
      { id: 'x', range: R(0, 0, 0, 0), type: 'list', options: [{ value: 'A' }], strict: false },
    ])
  })
})
