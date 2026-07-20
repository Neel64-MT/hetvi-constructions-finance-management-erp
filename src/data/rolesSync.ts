import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as rolesApi from '../api/resources/roles'
import { replaceCollection } from './store'

export async function syncRolesFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => rolesApi.listRoles({ page, limit }))
  replaceCollection('roles', items)
}
