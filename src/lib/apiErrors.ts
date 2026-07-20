import { ApiError } from '../api/client'
import type { FieldValidationError } from '../api/types'

export function fieldErrorsFromApi(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.errors) return {}
  const raw = err.errors
  if (!Array.isArray(raw)) return {}
  const out: Record<string, string> = {}
  for (const item of raw as FieldValidationError[]) {
    if (item?.field && item?.message) out[item.field] = item.message
  }
  return out
}

export function messageFromApi(err: unknown, fallback = 'Request failed'): string {
  if (err instanceof ApiError) return err.message || fallback
  if (err instanceof Error) {
    const msg = err.message || fallback
    // Never surface raw JSON/HTML parse noise to the user
    if (/Unexpected token|is not valid JSON|<!DOCTYPE/i.test(msg)) {
      return 'Unable to reach the API. Check that the backend is running on port 3000.'
    }
    return msg
  }
  return fallback
}
