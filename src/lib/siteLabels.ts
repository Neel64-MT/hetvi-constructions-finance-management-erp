import type { Site } from '../types'

export function siteDisplayLabel(
  site: Pick<Site, 'id' | 'name' | 'parentSiteId'>,
  sites: Site[],
): string {
  if (!site.parentSiteId) return site.name
  const parent = sites.find((s) => s.id === site.parentSiteId)
  return parent ? `${parent.name} › ${site.name}` : site.name
}

export function siteOptionsWithLabels(sites: Site[]): Array<Site & { label: string }> {
  return sites.map((site) => ({
    ...site,
    label: siteDisplayLabel(site, sites),
  }))
}
