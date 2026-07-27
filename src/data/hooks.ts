import { useSyncExternalStore } from 'react'
import type { CollectionName, Collections, Settings } from '../types'
import { getCollection, subscribe, getSettings } from './store'

/** Live view of a collection — re-renders on any store mutation. */
export function useCollection<K extends CollectionName>(name: K): Collections[K] {
  return useSyncExternalStore(
    subscribe,
    () => getCollection(name),
    () => getCollection(name),
  )
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, getSettings, getSettings)
}

/** All master collections at once — used by transaction forms & the generic
 * master page to resolve FK selects/labels. */
export function useLookups() {
  return {
    banks: useCollection('banks'),
    districts: useCollection('districts'),
    categories: useCollection('categories'),
    subCategories: useCollection('subCategories'),
    agencies: useCollection('agencies'),
    roles: useCollection('roles'),
    incomeCategories: useCollection('incomeCategories'),
    incomeSubCategories: useCollection('incomeSubCategories'),
    expenseCategories: useCollection('expenseCategories'),
    expenseSubCategories: useCollection('expenseSubCategories'),
    sites: useCollection('sites'),
    secondarySites: useCollection('secondarySites'),
    employeeCategories: useCollection('employeeCategories'),
    employees: useCollection('employees'),
    vendorCategories: useCollection('vendorCategories'),
    vendors: useCollection('vendors'),
    items: useCollection('items'),
    investors: useCollection('investors'),
  }
}

export type Lookups = ReturnType<typeof useLookups>
