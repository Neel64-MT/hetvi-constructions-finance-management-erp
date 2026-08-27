export function formatCurrency(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  return '₹ ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export function formatNumber(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  return n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatDate(iso?: string): string {
  if (!iso) return '—'
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso)
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
}

/** Format YYYY-MM-DD (or ISO) as DD-MM-YYYY for exports. */
export function formatDateDMY(iso?: string): string {
  if (!iso) return ''
  const raw = iso.length >= 10 ? iso.slice(0, 10) : iso
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (m) return `${m[3]}-${m[2]}-${m[1]}`
  const d = new Date(iso.length <= 10 ? iso + 'T00:00:00' : iso)
  if (isNaN(d.getTime())) return iso
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  return `${dd}-${mm}-${yyyy}`
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10)
}

export function monthStartISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`
}

/** Indian FY start (1 Apr). Month ≥ April → this year; else previous year. */
export function financialYearStartISO(ref: Date = new Date()): string {
  const y = ref.getMonth() >= 3 ? ref.getFullYear() : ref.getFullYear() - 1
  return `${y}-04-01`
}

/** Indian FY end (31 Mar of the year after FY start). */
export function financialYearEndISO(ref: Date = new Date()): string {
  const y = ref.getMonth() >= 3 ? ref.getFullYear() + 1 : ref.getFullYear()
  return `${y}-03-31`
}

/** P&L / Balance Sheet date label, e.g. 2026-04-01 → 01/04/2026 */
export function formatPnlDateShort(iso?: string): string {
  if (!iso) return '—'
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.slice(0, 10))
  if (!m) return iso
  return `${m[3]}/${m[2]}/${m[1]}`
}

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase())
}

/**
 * Keep From ≤ To when either date filter changes.
 * If From moves past To, To follows; if To moves before From, From follows.
 */
export function patchDateRange(
  current: { from: string; to: string },
  patch: { from?: string; to?: string },
): { from: string; to: string } {
  let from = patch.from !== undefined ? patch.from : current.from
  let to = patch.to !== undefined ? patch.to : current.to
  if (from && to && from > to) {
    if (patch.from !== undefined) to = from
    else if (patch.to !== undefined) from = to
    else to = from
  }
  return { from, to }
}
