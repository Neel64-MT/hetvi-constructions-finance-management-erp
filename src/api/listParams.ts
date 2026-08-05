import type { Status } from '../types'
import type { Paginated } from './types'

export interface MasterListParams {
  page?: number
  limit?: number
  search?: string
  status?: Status
  sortBy?: string
  sortOrder?: 'asc' | 'desc'
}

export function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const q = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue
    q.set(k, String(v))
  }
  const s = q.toString()
  return s ? `?${s}` : ''
}

/** Fetch all pages for dropdown hydration (max limit per request). */
export async function fetchAllPages<T>(
  fetchPage: (page: number, limit: number) => Promise<Paginated<T>>,
  limit = 100,
): Promise<T[]> {
  const first = await fetchPage(1, limit)
  const items = [...first.items]
  for (let p = 2; p <= first.totalPages; p++) {
    const next = await fetchPage(p, limit)
    items.push(...next.items)
  }
  return items
}
