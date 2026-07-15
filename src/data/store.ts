import type { Collections, CollectionName, Settings } from '../types'
import { seedDB } from './seed'

// ============================================================================
// Tiny localStorage-backed data store with pub/sub for React (useSyncExternalStore).
// This is the single data-access layer — swap it for an API/Supabase later
// without touching the pages, which only talk to these functions/hooks.
// ============================================================================

const DB_KEY = 'finerp_db_v1'
const SETTINGS_KEY = 'finerp_settings_v1'

const DEFAULT_SETTINGS: Settings = {
  openingCashBalance: 0,
  companyName: 'FinERP',
}

let cache: Collections | null = null
let settingsCache: Settings | null = null
const listeners = new Set<() => void>()

function loadDB(): Collections {
  if (cache) return cache
  try {
    const raw = localStorage.getItem(DB_KEY)
    if (raw) {
      cache = JSON.parse(raw) as Collections
      return cache
    }
  } catch {
    /* corrupt storage — fall through to seed */
  }
  cache = seedDB()
  persist()
  return cache
}

function persist() {
  if (cache) localStorage.setItem(DB_KEY, JSON.stringify(cache))
}

function emit() {
  listeners.forEach((l) => l())
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Stable snapshot of one collection (reference only changes on mutation). */
export function getCollection<K extends CollectionName>(name: K): Collections[K] {
  return loadDB()[name]
}

export function newId(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return 'id_' + Math.random().toString(36).slice(2) + Date.now().toString(36)
}

type Insertable<K extends CollectionName> = Omit<Collections[K][number], 'id' | 'createdAt'> &
  Partial<Pick<Collections[K][number], 'id' | 'createdAt'>>

export function insert<K extends CollectionName>(name: K, row: Insertable<K>): Collections[K][number] {
  const db = loadDB()
  const record = {
    id: newId(),
    createdAt: new Date().toISOString(),
    ...row,
  } as Collections[K][number]
  // replace the array (new reference) so subscribers re-render
  db[name] = [...db[name], record] as Collections[K]
  persist()
  emit()
  return record
}

export function update<K extends CollectionName>(
  name: K,
  id: string,
  patch: Partial<Collections[K][number]>,
): void {
  const db = loadDB()
  db[name] = db[name].map((r) => (r.id === id ? { ...r, ...patch } : r)) as Collections[K]
  persist()
  emit()
}

export function remove<K extends CollectionName>(name: K, id: string): void {
  const db = loadDB()
  db[name] = db[name].filter((r) => r.id !== id) as Collections[K]
  persist()
  emit()
}

export function getById<K extends CollectionName>(name: K, id?: string | null): Collections[K][number] | undefined {
  if (!id) return undefined
  return loadDB()[name].find((r) => r.id === id)
}

// ---- Settings --------------------------------------------------------------

export function getSettings(): Settings {
  if (settingsCache) return settingsCache
  try {
    const raw = localStorage.getItem(SETTINGS_KEY)
    settingsCache = raw ? { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } : { ...DEFAULT_SETTINGS }
  } catch {
    settingsCache = { ...DEFAULT_SETTINGS }
  }
  return settingsCache!
}

export function saveSettings(patch: Partial<Settings>): void {
  settingsCache = { ...getSettings(), ...patch }
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settingsCache))
  emit()
}

// ---- Danger zone / utilities ----------------------------------------------

export function resetToSeed(): void {
  cache = seedDB()
  persist()
  emit()
}

export function clearAll(): void {
  cache = {
    banks: [], incomeCategories: [], incomeSubCategories: [], expenseCategories: [],
    expenseSubCategories: [], sites: [], employeeCategories: [], employees: [],
    vendorCategories: [], vendors: [], items: [], bankEntries: [], cashEntries: [],
    bills: [], billSettlements: [],
    users: cache?.users ?? seedDB().users, // keep the login user
  }
  persist()
  emit()
}
