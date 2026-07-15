/** Normalize values so null/undefined/'' and number/string compare cleanly. */
function norm(v: unknown): string {
  if (v == null || v === '') return ''
  if (typeof v === 'boolean') return v ? '1' : '0'
  return String(v)
}

/**
 * True when any listed key differs between current and original.
 * Use on edit modals so "Save changes" stays disabled until the user edits something.
 */
export function isDirty(
  current: object | null | undefined,
  original: object | null | undefined,
  keys: string[],
): boolean {
  if (!current || !original) return false
  const a = current as Record<string, unknown>
  const b = original as Record<string, unknown>
  return keys.some((k) => norm(a[k]) !== norm(b[k]))
}
