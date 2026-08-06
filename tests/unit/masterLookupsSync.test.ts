import { describe, expect, it } from 'vitest'
import { mapLookupsToStore } from '../../src/data/masterLookupsSync'
import type { MasterLookupsBundle } from '../../src/api/resources/lookups'

const bundle: MasterLookupsBundle = {
  banks: [{ id: 'b1', name: 'HDFC', status: 'active' }],
  districts: [{ id: 'd1', name: 'Pune', status: 'active' }],
  agencies: [{ id: 'a1', name: 'Agency', status: 'active', districtId: 'd1' }],
  categories: [{ id: 'c1', name: 'Income', status: 'active' }],
  subCategories: [{ id: 's1', name: 'Interest', status: 'active', categoryId: 'c1' }],
  sites: [],
  secondarySites: [],
  vendors: [],
  employees: [],
  partners: [{ id: 'p1', name: 'Acme Partner', status: 'active' }],
  roles: [{ id: 'r1', code: 'admin', name: 'Admin', isActive: true }],
}

describe('mapLookupsToStore', () => {
  it('maps compact DTOs into store shapes with safe defaults', () => {
    const mapped = mapLookupsToStore(bundle)
    expect(mapped.banks[0]).toMatchObject({
      id: 'b1',
      name: 'HDFC',
      accountNumber: '',
      openingBalance: 0,
      status: 'active',
    })
    expect(mapped.agencies[0]).toMatchObject({ districtId: 'd1' })
    expect(mapped.subCategories[0]).toMatchObject({ categoryId: 'c1' })
    expect(mapped.roles[0]).toMatchObject({ code: 'admin', isActive: true, isSystem: false })
  })
})
