import { describe, expect, it } from 'vitest'
import { countUnresolvedAgencies } from '../../src/api/billImportTypes'
import {
  billImportStatusLabel,
  billImportSummaryMessage,
  isBillImportJobActive,
  isBillImportJobTerminal,
  isBillImportNeedsMapping,
} from '../../src/lib/billImportPoll'

describe('billImportPoll helpers', () => {
  it('detects active and terminal statuses', () => {
    expect(isBillImportJobActive('processing')).toBe(true)
    expect(isBillImportJobActive('completed')).toBe(false)
    expect(isBillImportJobTerminal('completed')).toBe(true)
    expect(isBillImportJobTerminal('queued')).toBe(false)
    expect(isBillImportNeedsMapping('needs_master_mapping')).toBe(true)
  })

  it('labels statuses for UI', () => {
    expect(billImportStatusLabel('needs_master_mapping')).toBe('Needs party mapping')
    expect(billImportStatusLabel('partial')).toBe('Completed with errors')
  })

  it('counts unresolved agencies', () => {
    expect(countUnresolvedAgencies({ agencies: [{ alias: 'X', rowCount: 1, sampleRows: [5] }] })).toBe(1)
  })

  it('builds mapping pause message', () => {
    const msg = billImportSummaryMessage({
      status: 'needs_master_mapping',
      successCount: 0,
      skippedCount: 0,
      failedCount: 0,
      unresolvedMasters: { agencies: [{ alias: 'ken', rowCount: 2, sampleRows: [5, 6] }] },
    })
    expect(msg).toContain('Map 1 party')
  })
})
