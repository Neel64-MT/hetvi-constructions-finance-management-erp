import { apiRequest } from '../client'
import type { DiagnosticsDto, HealthDto } from '../commonTypes'

/** Public health check — no JWT. Accepts 503 when DB is down (degraded). */
export async function getHealth(): Promise<HealthDto> {
  return apiRequest<HealthDto>('/health', { auth: false, allowStatuses: [503] })
}

export async function getDiagnostics(): Promise<DiagnosticsDto> {
  return apiRequest<DiagnosticsDto>('/health/diagnostics')
}
