import type { CollectionName } from '../../types'
import type { Lookups } from '../../data/hooks'

export type MasterFieldType = 'text' | 'number' | 'textarea' | 'select'

export type ApiResource =
  | 'banks'
  | 'districts'
  | 'categories'
  | 'subCategories'
  | 'agencies'
  | 'roles'
  | 'sites'
  | 'secondarySites'
  | 'partners'

export interface MasterFieldConfig {
  name: string
  label: string
  type: MasterFieldType
  required?: boolean
  full?: boolean
  hint?: string
  /** for type 'select': which lookup collection provides options */
  lookup?: keyof Lookups
  /** for type 'select': a static list of options (used instead of a lookup) */
  options?: string[]
  /** show a filter dropdown for this select field above the list (dependent subs) */
  filterable?: boolean
  /** exclude from master row payload — handled separately in MasterPage */
  formOnly?: boolean
  /** exclude from list table columns (still shown in create/edit form) */
  hideInTable?: boolean
  /** allow typing a new option in the Site master's secondary site picker */
  creatable?: boolean
  default?: string | number
}

/** Districts in scope (~18) — used for the Site master's District dropdown. */
export const DISTRICTS = [
  'Aurangabad', 'Beed', 'Jalna', 'Latur', 'Osmanabad', 'Nanded', 'Parbhani', 'Hingoli',
  'Ahmednagar', 'Nashik', 'Dhule', 'Jalgaon', 'Buldhana', 'Akola', 'Amravati', 'Solapur',
  'Pune', 'Nagpur',
]

export interface ReferenceCheck {
  collection: CollectionName
  fields: string[]
  label: string
}

export interface MasterConfig {
  key: string
  collection: CollectionName
  /** When set and API mode is on, CRUD goes through REST instead of local store. */
  apiResource?: ApiResource
  statusField?: 'status' | 'isActive'
  title: string
  singular: string
  desc: string
  fields: MasterFieldConfig[]
  /** collections that reference this master by id — blocks hard delete */
  referencedBy: ReferenceCheck[]
}

export const MASTER_CONFIGS: Record<string, MasterConfig> = {
  banks: {
    key: 'banks',
    collection: 'banks',
    apiResource: 'banks',
    title: 'Bank Master',
    singular: 'Bank',
    desc: '',
    fields: [
      { name: 'name', label: 'Bank Name', type: 'text', required: true, hint: 'e.g. HDFC Aurangabad' },
      { name: 'accountName', label: 'Account Holder Name', type: 'text' },
      { name: 'accountNumber', label: 'Account Number', type: 'text', required: true },
      { name: 'ifsc', label: 'IFSC Code', type: 'text', required: true },
      { name: 'branchAddress', label: 'Branch Address', type: 'text', full: true },
      { name: 'openingBalance', label: 'Opening Balance', type: 'number', required: true, default: 0 },
      { name: 'ccLimit', label: 'CC Limit', type: 'number', default: 0 },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'bankEntries', fields: ['bankId'], label: 'bank entries' },
      { collection: 'billSettlements', fields: ['bankId'], label: 'bill settlements' },
    ],
  },

  partners: {
    key: 'partners',
    collection: 'partners',
    apiResource: 'partners',
    title: 'Partner Master',
    singular: 'Partner',
    desc: 'Business partners with contact and tax details.',
    fields: [
      { name: 'name', label: 'Partner Name', type: 'text', required: true },
      { name: 'contactPerson', label: 'Contact Person', type: 'text' },
      { name: 'mobile', label: 'Mobile Number', type: 'text' },
      { name: 'email', label: 'Email', type: 'text' },
      { name: 'gstNumber', label: 'GST Number', type: 'text', hint: 'Optional — 15 character GSTIN' },
      { name: 'panNumber', label: 'PAN Number', type: 'text', hint: 'Optional — 10 character PAN' },
      { name: 'address', label: 'Address', type: 'textarea', full: true },
      { name: 'city', label: 'City', type: 'text' },
      { name: 'state', label: 'State', type: 'text' },
      { name: 'pincode', label: 'Pincode', type: 'text' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [],
  },

  districts: {
    key: 'districts',
    collection: 'districts',
    apiResource: 'districts',
    title: 'District Master',
    singular: 'District',
    desc: 'Districts used for sites, agencies, and user assignments.',
    fields: [{ name: 'name', label: 'District Name', type: 'text', required: true }],
    referencedBy: [{ collection: 'agencies', fields: ['districtId'], label: 'agencies' }],
  },

  categories: {
    key: 'categories',
    collection: 'categories',
    apiResource: 'categories',
    title: 'Category Master',
    singular: 'Category',
    desc: 'Unified categories (Phase 2 API). Income/expense category masters remain separate for transactions.',
    fields: [{ name: 'name', label: 'Category Name', type: 'text', required: true }],
    referencedBy: [{ collection: 'subCategories', fields: ['categoryId'], label: 'sub categories' }],
  },

  'sub-categories': {
    key: 'sub-categories',
    collection: 'subCategories',
    apiResource: 'subCategories',
    title: 'Sub Category Master',
    singular: 'Sub Category',
    desc: 'Dependent on a parent category. Filter the list by parent below.',
    fields: [
      { name: 'categoryId', label: 'Category', type: 'select', lookup: 'categories', required: true, filterable: true },
      { name: 'name', label: 'Sub Category Name', type: 'text', required: true },
    ],
    referencedBy: [],
  },

  agencies: {
    key: 'agencies',
    collection: 'agencies',
    apiResource: 'agencies',
    title: 'Agency Master',
    singular: 'Agency',
    desc: 'Agencies may optionally belong to a district.',
    fields: [
      { name: 'name', label: 'Agency Name', type: 'text', required: true },
      {
        name: 'districtId',
        label: 'District',
        type: 'select',
        lookup: 'districts',
        filterable: true,
        hideInTable: true,
      },
    ],
    referencedBy: [],
  },

  roles: {
    key: 'roles',
    collection: 'roles',
    apiResource: 'roles',
    statusField: 'isActive',
    title: 'Role Master',
    singular: 'Role',
    desc: 'Role definitions (name and description). To assign a role to a user, use Admin → Users — not this screen.',
    fields: [
      { name: 'name', label: 'Role Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea', full: true },
    ],
    referencedBy: [],
  },

  'expense-categories': {
    key: 'expense-categories',
    collection: 'expenseCategories',
    title: 'Expense Category Master',
    singular: 'Expense Category',
    desc: 'Top-level expense classifications (separate from income). e.g. Work, Salary, House Rent.',
    fields: [
      { name: 'name', label: 'Category Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'expenseSubCategories', fields: ['categoryId'], label: 'expense sub categories' },
      { collection: 'bankEntries', fields: ['categoryId'], label: 'bank entries' },
      { collection: 'cashEntries', fields: ['categoryId'], label: 'cash entries' },
    ],
  },

  'expense-sub-categories': {
    key: 'expense-sub-categories',
    collection: 'expenseSubCategories',
    title: 'Expense Sub Category Master',
    singular: 'Expense Sub Category',
    desc: 'Always dependent on a parent Expense Category. Filter the list by parent below.',
    fields: [
      { name: 'categoryId', label: 'Expense Category', type: 'select', lookup: 'expenseCategories', required: true, filterable: true },
      { name: 'name', label: 'Sub Category Name', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'bankEntries', fields: ['subCategoryId', 'subCategoryIds'], label: 'bank entries' },
      { collection: 'cashEntries', fields: ['subCategoryId', 'subCategoryIds'], label: 'cash entries' },
    ],
  },

  sites: {
    key: 'sites',
    collection: 'sites',
    apiResource: 'sites',
    title: 'Site Master',
    singular: 'Site',
    desc: 'Main sites / camps (e.g. Meerut, Auraiya). Link sub-locations via Secondary Site master.',
    fields: [
      { name: 'name', label: 'Site Name', type: 'text', required: true },
      { name: 'district', label: 'District', type: 'select', lookup: 'districts', hint: '' },
      {
        name: 'secondarySiteId',
        label: 'Secondary Site',
        type: 'select',
        lookup: 'secondarySites',
        formOnly: true,
        creatable: true,
        hint: '',
      },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'bankEntries', fields: ['siteId'], label: 'bank entries' },
      { collection: 'cashEntries', fields: ['siteId'], label: 'cash entries' },
      { collection: 'bills', fields: ['siteId'], label: 'bills' },
      { collection: 'secondarySites', fields: ['siteId'], label: 'secondary sites' },
    ],
  },

  'secondary-sites': {
    key: 'secondary-sites',
    collection: 'secondarySites',
    apiResource: 'secondarySites',
    title: 'Secondary Site Master',
    singular: 'Secondary Site',
    desc: 'Reference / sub-sites linked to a main site. Managed in masters or via Site Name composites on import (Excel Ref is Employee, not this master).',
    fields: [
      { name: 'name', label: 'Reference Site Name', type: 'text', required: true },
      {
        name: 'siteId',
        label: 'Main Site',
        type: 'select',
        lookup: 'sites',
        required: true,
        filterable: true,
        hint: 'Parent site only',
      },
    ],
    referencedBy: [{ collection: 'cashEntries', fields: ['refSiteId'], label: 'cash entries' }],
  },

  'employee-categories': {
    key: 'employee-categories',
    collection: 'employeeCategories',
    title: 'Employee Category Master',
    singular: 'Employee Category',
    desc: 'Used to group employees for filtering/reporting. e.g. Site Owner, Cash Handler.',
    fields: [{ name: 'name', label: 'Category Name', type: 'text', required: true }],
    referencedBy: [{ collection: 'employees', fields: ['categoryId'], label: 'employees' }],
  },

  employees: {
    key: 'employees',
    collection: 'employees',
    title: 'Employee Master',
    singular: 'Employee',
    desc: 'One employee master used for Payment By / Paid By / Receiver roles on transactions.',
    fields: [
      { name: 'name', label: 'Employee Name', type: 'text', required: true },
      { name: 'categoryId', label: 'Employee Category', type: 'select', lookup: 'employeeCategories', required: true, filterable: true },
      { name: 'phone', label: 'Phone', type: 'text' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'bankEntries', fields: ['paymentByEmployeeId', 'paidByEmployeeId'], label: 'bank entries' },
      { collection: 'cashEntries', fields: ['receiverEmployeeId', 'paymentByEmployeeId'], label: 'cash entries' },
    ],
  },

  'vendor-categories': {
    key: 'vendor-categories',
    collection: 'vendorCategories',
    title: 'Vendor Category Master',
    singular: 'Vendor Category',
    desc: 'Groups vendors/contractors. e.g. Contractor, Electrician, Material Supplier.',
    fields: [{ name: 'name', label: 'Category Name', type: 'text', required: true }],
    referencedBy: [{ collection: 'vendors', fields: ['categoryId'], label: 'vendors' }],
  },

  vendors: {
    key: 'vendors',
    collection: 'vendors',
    title: 'Vendor (Contractor) Master',
    singular: 'Vendor',
    desc: 'Independent of Site by design — one contractor can work across many sites. No site link.',
    fields: [
      { name: 'name', label: 'Vendor / Contractor Name', type: 'text', required: true },
      { name: 'categoryId', label: 'Vendor Category', type: 'select', lookup: 'vendorCategories', required: true, filterable: true },
      { name: 'phone', label: 'Contact / Phone', type: 'text' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [
      { collection: 'bankEntries', fields: ['vendorId'], label: 'bank entries' },
      { collection: 'cashEntries', fields: ['vendorId'], label: 'cash entries' },
      { collection: 'bills', fields: ['vendorId'], label: 'bills' },
    ],
  },

  items: {
    key: 'items',
    collection: 'items',
    title: 'Item Master',
    singular: 'Item',
    desc: 'Items selected on bills. e.g. Cement, Steel Rod, PVC Pipe.',
    fields: [
      { name: 'name', label: 'Item Name', type: 'text', required: true },
      { name: 'unit', label: 'Unit', type: 'text', hint: 'e.g. Bag, Kg, Meter' },
      { name: 'notes', label: 'Notes', type: 'textarea', full: true },
    ],
    referencedBy: [{ collection: 'bills', fields: ['itemId'], label: 'bills' }],
  },
}
