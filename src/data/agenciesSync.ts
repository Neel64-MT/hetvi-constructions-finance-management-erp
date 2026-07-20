import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as agenciesApi from '../api/resources/agencies'
import { replaceCollection } from './store'

export async function syncAgenciesFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => agenciesApi.listAgencies({ page, limit }))
  replaceCollection('agencies', items)
}
