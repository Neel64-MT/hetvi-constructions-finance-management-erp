import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as categoriesApi from '../api/resources/categories'
import { replaceCollection } from './store'

export async function syncCategoriesFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => categoriesApi.listCategories({ page, limit }))
  replaceCollection('categories', items)
}
