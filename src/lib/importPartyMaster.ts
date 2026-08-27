/** Failed import rows that can be fixed by creating the Party Name in masters. */
export function isMissingPartyMasterError(reason: string | null | undefined): boolean {
  if (!reason) return false
  return (
    /Agency Master|Vendor Master/i.test(reason) &&
    /could not be linked|was not found|exists in/i.test(reason)
  )
}

export function partyNameFromImportRaw(raw: unknown): string {
  if (!raw || typeof raw !== 'object') return ''
  const o = raw as Record<string, unknown>
  for (const key of ['Party Name', 'party', 'partyName', 'Contractor', 'Site Name', 'title']) {
    const s = String(o[key] ?? '').trim()
    if (s && s !== '—') return s
  }
  return ''
}
