import { isApiEnabled } from '../config/env'
import { fetchAllPages } from '../api/listParams'
import * as banksApi from '../api/resources/banks'
import { replaceCollection } from './store'

export async function syncBanksFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const items = await fetchAllPages((page, limit) => banksApi.listBanks({ page, limit, status: undefined }))
  replaceCollection('banks', items)
}
