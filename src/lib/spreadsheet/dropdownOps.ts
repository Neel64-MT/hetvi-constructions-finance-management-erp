import type { CellValueInput } from '../../api/excelSheetTypes'
import type { CellRange } from './address'
import { optionFor, rangesOverlap, ruleText, subtractRange, type DropdownOption, type DropdownRule } from './sheetRules'

/** Chip colours offered in the dropdown dialog (light backgrounds that keep dark text readable). */
export const CHIP_COLORS = [
  '#e8eaed', '#c6dafc', '#b7e1cd', '#fce8b2', '#f4c7c3', '#e1d5f5',
  '#ffd8b1', '#c9eff5', '#d7e6c2', '#fad2e1', '#d1d5db', '#bfdbfe',
]
export const DEFAULT_CHIP_COLOR = '#e8eaed'

export const newRuleId = () => `dd${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`

/** Value stored when an option is picked: numbers and booleans stay typed when they print back identically. */
export function optionValue(option: string): CellValueInput {
  const t = option.trim()
  if (/^[+-]?\d+(\.\d+)?$/.test(t) && String(Number(t)) === option) return { type: 'number', v: Number(t) }
  if (option === 'TRUE' || option === 'FALSE') return { type: 'boolean', v: option === 'TRUE' }
  return { type: 'text', v: option }
}

export type RuleCheck =
  | { ok: true; value: CellValueInput | null }
  | { ok: false }

/**
 * Checks a value against a dropdown rule. A case-insensitive match is replaced by the exact option;
 * other values pass only when the rule is not strict. Empty cells and formulas are always allowed.
 */
export function checkRuleValue(rule: DropdownRule, value: CellValueInput | null): RuleCheck {
  const text = ruleText(value)
  if (text === null || text === '') return { ok: true, value }
  const opt = optionFor(rule, text)
  if (opt) return { ok: true, value: opt.value === text ? value : optionValue(opt.value) }
  return rule.strict ? { ok: false } : { ok: true, value }
}

/** Adds (or replaces) a rule; other rules lose the cells it now covers. */
export function upsertRule(rules: DropdownRule[], rule: DropdownRule): DropdownRule[] {
  return [...clearRules(rules.filter((r) => r.id !== rule.id), rule.range), rule]
}

/** Removes dropdowns from every cell in the range, splitting rules that only partly overlap. */
export function clearRules(rules: DropdownRule[], range: CellRange): DropdownRule[] {
  const out: DropdownRule[] = []
  for (const rule of rules) {
    if (!rangesOverlap(rule.range, range)) {
      out.push(rule)
      continue
    }
    subtractRange(rule.range, range).forEach((part, i) => out.push({ ...rule, id: i === 0 ? rule.id : newRuleId(), range: part }))
  }
  return out
}

/** Trims, drops blanks and case-insensitive duplicates (first spelling wins). */
export function cleanOptions(options: DropdownOption[]): DropdownOption[] {
  const seen = new Set<string>()
  const out: DropdownOption[] = []
  for (const o of options) {
    const value = o.value.trim()
    const key = value.toLowerCase()
    if (!value || seen.has(key)) continue
    seen.add(key)
    out.push(o.color ? { value, color: o.color } : { value })
  }
  return out
}
