import type { SecondarySite, Site } from '../types'

export function secondarySiteLabel(
  secondary: Pick<SecondarySite, 'id' | 'name' | 'siteId'>,
  sites: Site[],
): string {
  const main = sites.find((s) => s.id === secondary.siteId)
  return main ? `${main.name} › ${secondary.name}` : secondary.name
}

export function secondarySitesForMainSite(
  secondarySites: SecondarySite[],
  mainSiteId: string | null | undefined,
): SecondarySite[] {
  if (!mainSiteId) return []
  return secondarySites.filter((s) => s.siteId === mainSiteId && s.status === 'active')
}
