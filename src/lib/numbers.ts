import type { KeyboardEvent } from 'react'

/** Block typing minus / scientific-notation signs in number inputs. */
export function blockNegativeNumberKeys(e: KeyboardEvent<HTMLInputElement>): void {
  if (e.key === '-' || e.key === '+' || e.key === 'e' || e.key === 'E') e.preventDefault()
}

/**
 * Parse a number-input value and only accept non-negative finite numbers.
 * Empty string → 0. Negative or invalid → ignored (returns null).
 */
export function parseNonNegativeInput(raw: string): number | null {
  if (raw.trim() === '') return 0
  if (raw.trim().startsWith('-')) return null
  const n = Number(raw)
  if (!Number.isFinite(n) || n < 0) return null
  return n
}

/** Convenience for controlled number fields that store a number. */
export function onNonNegativeChange(raw: string, set: (n: number) => void): void {
  const n = parseNonNegativeInput(raw)
  if (n == null) return
  set(n)
}
