export const DEFAULT_COL_WIDTH = 100
export const DEFAULT_ROW_HEIGHT = 24
export const ROW_HEADER_WIDTH = 50
export const COL_HEADER_HEIGHT = 24
export const MIN_COL_WIDTH = 16
export const MAX_COL_WIDTH = 2000
export const MIN_ROW_HEIGHT = 12
export const MAX_ROW_HEIGHT = 1000

/** Prefix sums: offsets[i] is the start of item i, offsets[count] the total size. */
export function buildOffsets(count: number, sizes: Record<string, number>, fallback: number): Float64Array {
  const out = new Float64Array(count + 1)
  for (let i = 0; i < count; i++) {
    const s = sizes[String(i)]
    out[i + 1] = out[i] + (typeof s === 'number' && s > 0 ? s : fallback)
  }
  return out
}

/** Index of the item containing `pos` (clamped to [0, count-1]). */
export function indexAt(offsets: Float64Array, pos: number): number {
  const count = offsets.length - 1
  if (count <= 0) return 0
  if (pos <= 0) return 0
  if (pos >= offsets[count]) return count - 1
  let lo = 0
  let hi = count - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (offsets[mid] <= pos) lo = mid
    else hi = mid - 1
  }
  return lo
}

export const sizeOf = (offsets: Float64Array, i: number) => offsets[i + 1] - offsets[i]

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n))
