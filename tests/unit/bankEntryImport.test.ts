import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import {
  BANK_IMPORT_POLL_FAST_MS,
  BANK_IMPORT_POLL_SLOW_MS,
  BANK_IMPORT_POLL_MAPPING_MS,
  BANK_IMPORT_JOB_STORAGE_KEY,
  bankImportPollIntervalMs,
  bankImportSummaryMessage,
  isBankImportJobActive,
  isBankImportJobTerminal,
  isBankImportNeedsMapping,
  readStoredBankImportJobId,
  writeStoredBankImportJobId,
} from '../../src/lib/bankEntryImportPoll'
import {
  BANK_ENTRY_IMPORT_HEADERS,
  BANK_ENTRY_IMPORT_HEADER_ROW,
} from '../../src/lib/bankEntryImportTemplate'

describe('bankEntryImportPoll helpers', () => {
  it('detects active, mapping, and terminal statuses', () => {
    expect(isBankImportJobActive('queued')).toBe(true)
    expect(isBankImportJobActive('processing')).toBe(true)
    expect(isBankImportJobActive('needs_bank_mapping')).toBe(true)
    expect(isBankImportJobActive('needs_master_mapping')).toBe(true)
    expect(isBankImportJobActive('needs_category_mapping')).toBe(true)
    expect(isBankImportNeedsMapping('needs_bank_mapping')).toBe(true)
    expect(isBankImportNeedsMapping('needs_master_mapping')).toBe(true)
    expect(isBankImportNeedsMapping('needs_category_mapping')).toBe(true)
    expect(isBankImportJobActive('completed')).toBe(false)
    expect(isBankImportJobTerminal('partial')).toBe(true)
    expect(isBankImportJobTerminal('failed')).toBe(true)
    expect(isBankImportJobTerminal('needs_bank_mapping')).toBe(false)
    expect(isBankImportJobTerminal('processing')).toBe(false)
  })

  it('uses 2s poll then backs off to 5s after 30s; mapping uses slow poll', () => {
    const start = 1_000_000
    expect(bankImportPollIntervalMs(start, undefined, start + 1_000)).toBe(BANK_IMPORT_POLL_FAST_MS)
    expect(bankImportPollIntervalMs(start, undefined, start + 29_999)).toBe(BANK_IMPORT_POLL_FAST_MS)
    expect(bankImportPollIntervalMs(start, undefined, start + 30_000)).toBe(BANK_IMPORT_POLL_SLOW_MS)
    expect(bankImportPollIntervalMs(start, 'needs_bank_mapping', start + 1_000)).toBe(
      BANK_IMPORT_POLL_MAPPING_MS,
    )
    expect(bankImportPollIntervalMs(start, 'needs_category_mapping', start + 1_000)).toBe(
      BANK_IMPORT_POLL_MAPPING_MS,
    )
  })

  it('builds completion and mapping summary messages', () => {
    expect(bankImportSummaryMessage({
      status: 'completed',
      successCount: 10,
      skippedCount: 2,
      failedCount: 0,
    })).toMatch(/completed/)
    expect(bankImportSummaryMessage({
      status: 'needs_bank_mapping',
      successCount: 0,
      skippedCount: 0,
      failedCount: 0,
      unresolvedBanks: [{ alias: 'Kotak-1' }, { alias: 'HDFC' }],
    })).toMatch(/Map 2 Bank Type/)
    expect(bankImportSummaryMessage({
      status: 'needs_master_mapping',
      successCount: 0,
      skippedCount: 0,
      failedCount: 0,
    })).toMatch(/investor mapping|Party/)
    expect(bankImportSummaryMessage({
      status: 'needs_category_mapping',
      successCount: 0,
      skippedCount: 0,
      failedCount: 0,
      unresolvedCategories: [{ alias: 'Salary' }],
      unresolvedSubCategories: [{ particularAlias: 'Salary', alias: 'Staff Salary' }],
    })).toMatch(/Particular → Expense Category/)
    expect(bankImportSummaryMessage({
      status: 'failed',
      successCount: 0,
      skippedCount: 0,
      failedCount: 3,
      errorSummary: 'Missing mandatory headers: amount',
    })).toBe('Missing mandatory headers: amount')
  })
})

describe('Sheet1 template constants', () => {
  it('matches Bank Payment Register headers on row 3', () => {
    expect(BANK_ENTRY_IMPORT_HEADER_ROW).toBe(3)
    expect(BANK_ENTRY_IMPORT_HEADERS).toContain('Bank Type')
    expect(BANK_ENTRY_IMPORT_HEADERS).toContain('Party Name')
    expect(BANK_ENTRY_IMPORT_HEADERS).toContain('Type')
    expect(BANK_ENTRY_IMPORT_HEADERS).not.toContain('PaymentMode')
  })
})

describe('bank import jobId localStorage', () => {
  const store = new Map<string, string>()

  beforeEach(() => {
    store.clear()
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v) },
      removeItem: (k: string) => { store.delete(k) },
      clear: () => { store.clear() },
    })
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('reads and writes job id', () => {
    expect(readStoredBankImportJobId()).toBeNull()
    writeStoredBankImportJobId('abc-123')
    expect(store.get(BANK_IMPORT_JOB_STORAGE_KEY)).toBe('abc-123')
    expect(readStoredBankImportJobId()).toBe('abc-123')
    writeStoredBankImportJobId(null)
    expect(readStoredBankImportJobId()).toBeNull()
  })
})

describe('bankEntryImport API FormData', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  it('posts multipart file only to upload endpoint (no bankId)', async () => {
    const apiUpload = vi.fn(async () => ({
      jobId: 'job-1',
      status: 'queued',
      percent: 0,
      processedRows: 0,
      totalRows: 0,
      successCount: 0,
      failedCount: 0,
      skippedCount: 0,
      fileName: 'a.xlsx',
      createdAt: new Date().toISOString(),
      canCancel: true,
      canRetry: false,
      canResume: false,
      needsBankMapping: false,
      errorReportAvailable: false,
      resource: 'bank-entries',
      unresolvedBanks: [],
    }))
    vi.doMock('../../src/api/client', () => ({
      apiUpload,
      apiRequest: vi.fn(),
      apiDownload: vi.fn(),
    }))

    const mod = await import('../../src/api/resources/bankEntryImport')
    const file = new File([new Uint8Array([1, 2, 3])], 'entries.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    })
    await mod.uploadBankEntryImport(file)

    expect(apiUpload).toHaveBeenCalledTimes(1)
    const [path, formData] = apiUpload.mock.calls[0]
    expect(path).toBe('/imports/bank-entries/upload')
    expect(formData).toBeInstanceOf(FormData)
    expect(formData.get('bankId')).toBeNull()
    expect(formData.get('file')).toBeInstanceOf(File)
  })
})
