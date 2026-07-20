import { isApiEnabled } from '../config/env'
import * as banksApi from '../api/resources/banks'
import { replaceCollection } from './store'

export async function syncBanksFromApi(): Promise<void> {
  if (!isApiEnabled()) return
  const page = await banksApi.listBanks({ limit: 100 })
  replaceCollection('banks', page.items)
}
