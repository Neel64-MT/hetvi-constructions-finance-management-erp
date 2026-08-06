import { isApiEnabled } from '../config/env'
import * as lookupsApi from '../api/resources/lookups'
import type { MasterLookupsBundle } from '../api/resources/lookups'
import type { Agency, Bank, Category, District, Employee, Role, SecondarySite, Site, Status, SubCategory, Vendor } from '../types'
import { replaceCollection } from './store'

function asStatus(s: string): Status {
  return s === 'inactive' ? 'inactive' : 'active'
}

/** Map compact lookup DTOs into store collection shapes (safe defaults for required fields). */
export function mapLookupsToStore(bundle: MasterLookupsBundle): {
  banks: Bank[]
  districts: District[]
  agencies: Agency[]
  categories: Category[]
  subCategories: SubCategory[]
  sites: Site[]
  secondarySites: SecondarySite[]
  vendors: Vendor[]
  employees: Employee[]
  roles: Role[]
} {
  const now = new Date().toISOString()
  return {
    banks: bundle.banks.map((b) => ({
      id: b.id,
      name: b.name,
      accountNumber: '',
      ifsc: '',
      branchAddress: '',
      openingBalance: 0,
      status: asStatus(String(b.status)),
      createdAt: now,
    })),
    districts: bundle.districts.map((d) => ({
      id: d.id,
      name: d.name,
      status: asStatus(String(d.status)),
      createdAt: now,
    })),
    agencies: bundle.agencies.map((a) => ({
      id: a.id,
      name: a.name,
      districtId: a.districtId,
      status: asStatus(String(a.status)),
      createdAt: now,
    })),
    categories: bundle.categories.map((c) => ({
      id: c.id,
      name: c.name,
      status: asStatus(String(c.status)),
      createdAt: now,
    })),
    subCategories: bundle.subCategories.map((s) => ({
      id: s.id,
      name: s.name,
      categoryId: s.categoryId,
      status: asStatus(String(s.status)),
      createdAt: now,
    })),
    sites: bundle.sites.map((s) => ({
      id: s.id,
      name: s.name,
      parentSiteId: s.parentSiteId ?? null,
      status: asStatus(String(s.status)),
      createdAt: now,
    })),
    secondarySites: (bundle.secondarySites ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      siteId: s.siteId,
      status: asStatus(String(s.status)),
      createdAt: now,
    })),
    vendors: bundle.vendors.map((v) => ({
      id: v.id,
      name: v.name,
      categoryId: v.categoryId ?? '',
      status: asStatus(String(v.status)),
      createdAt: now,
    })),
    employees: bundle.employees.map((e) => ({
      id: e.id,
      name: e.name,
      categoryId: e.categoryId ?? '',
      status: asStatus(String(e.status)),
      createdAt: now,
    })),
    roles: bundle.roles.map((r) => ({
      id: r.id,
      code: r.code,
      name: r.name,
      isSystem: false,
      isActive: r.isActive,
      createdAt: now,
    })),
  }
}

export async function syncMasterLookups(): Promise<void> {
  if (!isApiEnabled()) return
  const bundle = await lookupsApi.getMasterLookups()
  const mapped = mapLookupsToStore(bundle)
  replaceCollection('banks', mapped.banks)
  replaceCollection('districts', mapped.districts)
  replaceCollection('agencies', mapped.agencies)
  replaceCollection('categories', mapped.categories)
  replaceCollection('subCategories', mapped.subCategories)
  replaceCollection('sites', mapped.sites)
  replaceCollection('secondarySites', mapped.secondarySites)
  replaceCollection('vendors', mapped.vendors)
  replaceCollection('employees', mapped.employees)
  replaceCollection('roles', mapped.roles)
}
