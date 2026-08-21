import type { Collections } from '../types'

// Deterministic id helper for seed data (real rows use crypto.randomUUID)
let n = 0
const sid = (p: string) => `${p}_${(++n).toString().padStart(3, '0')}`
const now = '2026-01-01T00:00:00.000Z'
const base = { createdAt: now }

/**
 * Local/offline seed — masters and sample transactions live in the API DB
 * (`backend` `npm run prisma:seed`). Only login users + roles remain here.
 */
const users = [
  { id: sid('user'), email: 'admin@mailinator.com', password: '#Admin@123', name: 'Admin', role: 'admin', ...base },
  { id: sid('user'), email: 'user@mailinator.com', password: '#User@123', name: 'User', role: 'user', ...base },
  ]

  const roles = [
    { id: sid('role'), code: 'admin', name: 'Administrator', isSystem: true, isActive: true, ...base },
    { id: sid('role'), code: 'user', name: 'User', isSystem: true, isActive: true, ...base },
  ]

export function seedDB(): Collections {
  return {
    banks: [],
    districts: [],
    categories: [],
    subCategories: [],
    agencies: [],
    roles,
    partners: [],
    expenseCategories: [],
    expenseSubCategories: [],
    sites: [],
    secondarySites: [],
    employeeCategories: [],
    employees: [],
    vendorCategories: [],
    vendors: [],
    items: [],
    bankEntries: [],
    cashEntries: [],
    bills: [],
    billSettlements: [],
    investors: [],
    investments: [],
    investmentTransactions: [],
    loans: [],
    users,
  }
}
