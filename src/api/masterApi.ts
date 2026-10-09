import type { MasterListParams } from '../api/listParams'
import type { Paginated } from '../api/types'
import type { Status } from '../types'
import * as banksApi from '../api/resources/banks'
import * as districtsApi from '../api/resources/districts'
import * as categoriesApi from '../api/resources/categories'
import * as subCategoriesApi from '../api/resources/subCategories'
import * as agenciesApi from '../api/resources/agencies'
import * as rolesApi from '../api/resources/roles'
import * as secondarySitesApi from '../api/resources/secondarySites'
import * as sitesApi from '../api/resources/sites'
import * as partnersApi from '../api/resources/partners'
import type { ApiResource } from '../pages/masters/masterConfigs'

export interface MasterApiAdapter<T extends { id: string }> {
  list: (params: MasterListParams & Record<string, unknown>, signal?: AbortSignal) => Promise<Paginated<T>>
  get: (id: string) => Promise<T>
  create: (body: Record<string, unknown>) => Promise<T>
  update: (id: string, body: Record<string, unknown>) => Promise<T>
  setStatus: (id: string, active: boolean) => Promise<T>
  remove: (id: string) => Promise<void>
}

function statusMaster<T extends { id: string }>(api: {
  list: (p: MasterListParams & Record<string, unknown>, signal?: AbortSignal) => Promise<Paginated<T>>
  get: (id: string) => Promise<T>
  create: (body: Record<string, unknown>) => Promise<T>
  update: (id: string, body: Record<string, unknown>) => Promise<T>
  setStatus: (id: string, status: Status) => Promise<T>
  remove: (id: string) => Promise<void>
}): MasterApiAdapter<T> {
  return {
    list: api.list,
    get: api.get,
    create: api.create,
    update: api.update,
    setStatus: (id, active) => api.setStatus(id, active ? 'active' : 'inactive'),
    remove: api.remove,
  }
}

export const MASTER_API: Record<ApiResource, MasterApiAdapter<{ id: string }>> = {
  banks: statusMaster({
    list: (p) => banksApi.listBanks(p),
    get: banksApi.getBank,
    create: (b) => banksApi.createBank(b as Parameters<typeof banksApi.createBank>[0]),
    update: (id, b) => banksApi.updateBank(id, b as Parameters<typeof banksApi.updateBank>[1]),
    setStatus: banksApi.setBankStatus,
    remove: banksApi.deleteBank,
  }),
  districts: statusMaster({
    list: (p) => districtsApi.listDistricts(p),
    get: districtsApi.getDistrict,
    create: (b) => districtsApi.createDistrict(b as districtsApi.DistrictInput),
    update: (id, b) => districtsApi.updateDistrict(id, b),
    setStatus: districtsApi.setDistrictStatus,
    remove: districtsApi.deleteDistrict,
  }),
  categories: statusMaster({
    list: (p) => categoriesApi.listCategories(p),
    get: categoriesApi.getCategory,
    create: (b) => categoriesApi.createCategory(b as categoriesApi.CategoryInput),
    update: (id, b) => categoriesApi.updateCategory(id, b),
    setStatus: categoriesApi.setCategoryStatus,
    remove: categoriesApi.deleteCategory,
  }),
  subCategories: statusMaster({
    list: (p) => subCategoriesApi.listSubCategories(p),
    get: subCategoriesApi.getSubCategory,
    create: (b) => subCategoriesApi.createSubCategory(b as subCategoriesApi.SubCategoryInput),
    update: (id, b) => subCategoriesApi.updateSubCategory(id, b),
    setStatus: subCategoriesApi.setSubCategoryStatus,
    remove: subCategoriesApi.deleteSubCategory,
  }),
  agencies: statusMaster({
    list: (p) => agenciesApi.listAgencies(p),
    get: agenciesApi.getAgency,
    create: (b) => agenciesApi.createAgency(b as agenciesApi.AgencyInput),
    update: (id, b) => agenciesApi.updateAgency(id, b),
    setStatus: agenciesApi.setAgencyStatus,
    remove: agenciesApi.deleteAgency,
  }),
  roles: {
    list: (p) => rolesApi.listRoles(p),
    get: rolesApi.getRole,
    create: (b) => rolesApi.createRole(b as rolesApi.RoleInput),
    update: (id, b) => rolesApi.updateRole(id, b),
    setStatus: (id, active) => rolesApi.setRoleStatus(id, active),
    remove: rolesApi.deleteRole,
  },
  sites: statusMaster({
    list: (p) => sitesApi.listSites(p),
    get: sitesApi.getSite,
    create: sitesApi.createSite,
    update: sitesApi.updateSite,
    setStatus: sitesApi.setSiteStatus,
    remove: sitesApi.deleteSite,
  }),
  secondarySites: statusMaster({
    list: (p) => secondarySitesApi.listSecondarySites(p),
    get: secondarySitesApi.getSecondarySite,
    create: (b) => secondarySitesApi.createSecondarySite(b as secondarySitesApi.SecondarySiteInput),
    update: (id, b) => secondarySitesApi.updateSecondarySite(id, b),
    setStatus: secondarySitesApi.setSecondarySiteStatus,
    remove: secondarySitesApi.deleteSecondarySite,
  }),
  partners: statusMaster({
    list: (p) => partnersApi.listPartners(p),
    get: partnersApi.getPartner,
    create: (b) => partnersApi.createPartner(b as partnersApi.PartnerInput),
    update: (id, b) => partnersApi.updatePartner(id, b),
    setStatus: partnersApi.setPartnerStatus,
    remove: partnersApi.deletePartner,
  }),
}

export function listFilterKey(resource: ApiResource): 'districtId' | 'categoryId' | 'siteId' | null {
  if (resource === 'agencies') return 'districtId'
  if (resource === 'subCategories') return 'categoryId'
  if (resource === 'secondarySites') return 'siteId'
  return null
}
