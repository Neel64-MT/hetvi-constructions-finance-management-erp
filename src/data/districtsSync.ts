import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as districtsApi from '../api/resources/districts'
import { replaceCollection } from './store'

export async function syncDistrictsFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => districtsApi.listDistricts({ page, limit }))
  replaceCollection('districts', items)
}
