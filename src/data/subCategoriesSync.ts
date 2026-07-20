import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as subCategoriesApi from '../api/resources/subCategories'
import { replaceCollection } from './store'

export async function syncSubCategoriesFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => subCategoriesApi.listSubCategories({ page, limit }))
  replaceCollection('subCategories', items)
}
