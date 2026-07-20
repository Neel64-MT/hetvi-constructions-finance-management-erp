/** API base URL without trailing slash. Empty = offline localStorage mode. */
export function getApiBaseUrl(): string {
  const raw = import.meta.env.VITE_API_BASE_URL
  if (typeof raw !== 'string') return ''
  return raw.trim().replace(/\/+$/, '')
}

export function isApiEnabled(): boolean {
  return getApiBaseUrl().length > 0
}
