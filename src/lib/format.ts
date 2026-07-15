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
