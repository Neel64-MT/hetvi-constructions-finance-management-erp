import { ApiError } from '../api/client'
import type { FieldValidationError } from '../api/types'

export function fieldErrorsFromApi(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !err.errors) {
    return conflictFieldErrors(err)
  }
  const raw = err.errors
  if (Array.isArray(raw)) {
    const out: Record<string, string> = {}
    for (const item of raw as FieldValidationError[]) {
      if (item?.field && item?.message) out[item.field] = item.message
    }
    if (Object.keys(out).length) return out
  }

  // Conflict / business errors: { code, details: { billNumber: ... } }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const details = (raw as { details?: Record<string, unknown> }).details
    if (details && typeof details === 'object' && 'billNumber' in details) {
      return { billNumber: err.message || 'Bill number already exists' }
    }
  }

  return conflictFieldErrors(err)
}

function conflictFieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError)) return {}
  if (err.status === 409 && /bill number/i.test(err.message)) {
    return { billNumber: err.message || 'Bill number already exists' }
  }
  return {}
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
