import { describe, expect, it } from 'vitest'
import { buildQuery, fetchAllPages } from '../../src/api/listParams'
import type { Paginated } from '../../src/api/types'

describe('buildQuery', () => {
  it('omits empty and nullish values', () => {
    expect(buildQuery({ a: 1, b: '', c: null, d: undefined, e: 'x' })).toBe('?a=1&e=x')
  })

  it('returns empty string when nothing to encode', () => {
    expect(buildQuery({})).toBe('')
  })
})

describe('fetchAllPages', () => {
  it('concatenates all pages', async () => {
    const pages: Record<number, Paginated<number>> = {
      1: { items: [1, 2], page: 1, limit: 2, total: 5, totalPages: 3 },
      2: { items: [3, 4], page: 2, limit: 2, total: 5, totalPages: 3 },
      3: { items: [5], page: 3, limit: 2, total: 5, totalPages: 3 },
    }
    const all = await fetchAllPages(async (page) => pages[page], 2)
    expect(all).toEqual([1, 2, 3, 4, 5])
  })
})
