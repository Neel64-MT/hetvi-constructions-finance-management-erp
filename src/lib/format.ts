export function formatCurrency(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  return '₹ ' + n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
}

export function formatNumber(value: number): string {
  const n = Number.isFinite(value) ? value : 0
  return n.toLocaleString('en-IN', { maximumFractionDigits: 2 })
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

export function titleCase(s: string): string {
  return s.replace(/\b\w/g, (c) => c.toUpperCase())
}
