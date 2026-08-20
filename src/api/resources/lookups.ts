import { apiRequest } from '../client'
import type { Status } from '../../types'

export interface LookupItemDto {
  id: string
  name: string
  status: Status | string
  districtId?: string
  categoryId?: string
  parentSiteId?: string | null
  siteId?: string
}

export interface LookupRoleDto {
  id: string
  code: string
  name: string
  isActive: boolean
}

export interface MasterLookupsBundle {
  banks: LookupItemDto[]
  districts: LookupItemDto[]
  agencies: Array<LookupItemDto & { districtId: string | null }>
  categories: LookupItemDto[]
  subCategories: Array<LookupItemDto & { categoryId: string }>
  sites: LookupItemDto[]
  secondarySites: Array<LookupItemDto & { siteId: string }>
  vendors: LookupItemDto[]
  employees: LookupItemDto[]
  partners: LookupItemDto[]
  roles: LookupRoleDto[]
}

/** Compact active masters for dropdowns — GET /lookups (masters:read). */
export async function getMasterLookups(): Promise<MasterLookupsBundle> {
  return apiRequest<MasterLookupsBundle>('/lookups')
}
