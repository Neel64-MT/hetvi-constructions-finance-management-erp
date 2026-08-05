import { apiRequest } from '../client'
import type { SearchResultDto } from '../commonTypes'
import { buildQuery } from '../listParams'

export async function globalSearch(params: {
  q: string
  types?: string
  limit?: number
}): Promise<SearchResultDto> {
  return apiRequest<SearchResultDto>(`/search${buildQuery({
    q: params.q,
    types: params.types,
    limit: params.limit ?? 8,
  })}`)
}

export async function listSearchTypes(): Promise<{ types: string[] }> {
  return apiRequest<{ types: string[] }>('/search/types')
}
