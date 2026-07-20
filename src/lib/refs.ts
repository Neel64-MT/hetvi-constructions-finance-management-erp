import type { Option } from '../components/SearchSelect'

interface NamedRow { id: string; name: string; status?: string; isActive?: boolean }

/** Build autocomplete options from a master collection (active-only by default,
 * but always keep an already-selected inactive row visible). */
export function toOptions<T extends NamedRow>(
  rows: T[],
  opts: { activeOnly?: boolean; selectedId?: string | null; hint?: (r: T) => string } = {},
): Option[] {
  const { activeOnly = true, selectedId, hint } = opts
  return rows
    .filter((r) => {
      if (!activeOnly) return true
      if (r.id === selectedId) return true
      if (r.isActive === false) return false
      if (r.status === 'inactive') return false
      return true
    })
    .map((r) => ({ value: r.id, label: r.name, hint: hint?.(r) }))
}

/** id -> name lookup map for fast table rendering. */
export function nameMap<T extends NamedRow>(rows: T[]): Record<string, string> {
  const m: Record<string, string> = {}
  for (const r of rows) m[r.id] = r.name
  return m
}

export function nameFrom(map: Record<string, string>, id?: string | null): string {
  if (!id) return '—'
  return map[id] ?? '—'
}
