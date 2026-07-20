import { syncAgenciesFromApi } from './agenciesSync'
import { syncBanksFromApi } from './banksSync'
import { syncCategoriesFromApi } from './categoriesSync'
import { syncDistrictsFromApi } from './districtsSync'
import { syncRolesFromApi } from './rolesSync'
import { syncSubCategoriesFromApi } from './subCategoriesSync'
import { isApiEnabled } from '../config/env'

export async function syncMasterLookups(): Promise<void> {
  if (!isApiEnabled()) return
  await Promise.all([
    syncBanksFromApi(),
    syncDistrictsFromApi(),
    syncCategoriesFromApi(),
    syncSubCategoriesFromApi(),
    syncAgenciesFromApi(),
    syncRolesFromApi(),
  ])
}
