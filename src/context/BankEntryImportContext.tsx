import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import type { BankEntryImportJobDto, ResolveBankMapping } from '../api/bankEntryImportTypes'
import * as bankEntryImportApi from '../api/resources/bankEntryImport'
import { ApiError } from '../api/client'
import { isApiEnabled } from '../config/env'
import { useAuth } from './AuthContext'
import { canImport, canWriteFinance } from '../lib/permissions'
import { messageFromApi } from '../lib/apiErrors'
import { useToast } from '../components/Toast'
import {
  BANK_IMPORT_ACTIVE_STATUS_QUERY,
  bankImportPollIntervalMs,
  bankImportSummaryMessage,
  bankImportToastKind,
  isBankImportJobActive,
  isBankImportJobTerminal,
  isBankImportNeedsMapping,
  readStoredBankImportJobId,
  writeStoredBankImportJobId,
} from '../lib/bankEntryImportPoll'

type TerminalListener = (job: BankEntryImportJobDto) => void

interface BankEntryImportContextValue {
  job: BankEntryImportJobDto | null
  tracking: boolean
  summaryOpen: boolean
  setSummaryOpen: (open: boolean) => void
  hasActiveJob: boolean
  canStartImport: boolean
  trackJob: (job: BankEntryImportJobDto) => void
  clearJob: () => void
  cancelActiveJob: () => Promise<void>
  retryActiveJob: (mode?: 'failed_only' | 'full') => Promise<void>
  resumeActiveJob: () => Promise<void>
  resolveAndResume: (mappings: ResolveBankMapping[]) => Promise<void>
  resolveVendorsAndResume: (payload: {
    mappings?: Array<{ alias: string; vendorId: string }>
    secondarySiteMappings?: Array<{ alias: string; secondarySiteId: string }>
    investorMappings?: Array<{ alias: string; investorId: string }>
  }) => Promise<void>
  resolveCategoriesAndResume: (payload: {
    categoryMappings: Array<{ alias: string; categoryId: string }>
    subCategoryMappings: Array<{
      particularAlias: string
      alias: string
      categoryId: string
      subCategoryId: string
    }>
  }) => Promise<void>
  downloadErrorReport: () => Promise<void>
  downloadLogReport: () => Promise<void>
  /** Single combined Success/Failed import log (preferred). */
  downloadImportLog: () => Promise<void>
  subscribeTerminal: (listener: TerminalListener) => () => void
}

const BankEntryImportContext = createContext<BankEntryImportContextValue | null>(null)

export function BankEntryImportProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [job, setJob] = useState<BankEntryImportJobDto | null>(null)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const trackingStartedAtRef = useRef<number>(Date.now())
  const notifiedTerminalIdRef = useRef<string | null>(null)
  const notifiedMappingIdRef = useRef<string | null>(null)
  const terminalListenersRef = useRef(new Set<TerminalListener>())
  const jobRef = useRef<BankEntryImportJobDto | null>(null)

  const enabled = isApiEnabled() && canImport(user)
  const canMutate = enabled && canWriteFinance(user)

  useEffect(() => {
    jobRef.current = job
  }, [job])

  const applyJob = useCallback((next: BankEntryImportJobDto | null) => {
    setJob(next)
    jobRef.current = next
    if (next && isBankImportJobActive(next.status)) {
      writeStoredBankImportJobId(next.jobId)
    } else if (!next || isBankImportJobTerminal(next.status)) {
      writeStoredBankImportJobId(null)
    }
  }, [])

  const notifyTerminal = useCallback((next: BankEntryImportJobDto) => {
    if (notifiedTerminalIdRef.current === next.jobId) return
    notifiedTerminalIdRef.current = next.jobId
    toast(bankImportSummaryMessage(next), bankImportToastKind(next.status))
    setSummaryOpen(true)
    for (const listener of terminalListenersRef.current) {
      try {
        listener(next)
      } catch {
        /* ignore listener errors */
      }
    }
  }, [toast])

  const notifyMapping = useCallback((next: BankEntryImportJobDto) => {
    if (notifiedMappingIdRef.current === next.jobId) return
    notifiedMappingIdRef.current = next.jobId
    toast(bankImportSummaryMessage(next), 'warning')
    setSummaryOpen(true)
  }, [toast])

  const applyJobRef = useRef(applyJob)
  const notifyTerminalRef = useRef(notifyTerminal)
  const notifyMappingRef = useRef(notifyMapping)
  applyJobRef.current = applyJob
  notifyTerminalRef.current = notifyTerminal
  notifyMappingRef.current = notifyMapping

  const trackJob = useCallback((next: BankEntryImportJobDto) => {
    trackingStartedAtRef.current = Date.now()
    notifiedTerminalIdRef.current = null
    if (!isBankImportNeedsMapping(next.status)) {
      notifiedMappingIdRef.current = null
    }
    applyJob(next)
    if (isBankImportJobTerminal(next.status)) {
      notifyTerminal(next)
    } else if (isBankImportNeedsMapping(next.status)) {
      notifyMapping(next)
    }
  }, [applyJob, notifyTerminal, notifyMapping])

  const clearJob = useCallback(() => {
    applyJob(null)
    setSummaryOpen(false)
    notifiedTerminalIdRef.current = null
    notifiedMappingIdRef.current = null
  }, [applyJob])

  const subscribeTerminal = useCallback((listener: TerminalListener) => {
    terminalListenersRef.current.add(listener)
    return () => {
      terminalListenersRef.current.delete(listener)
    }
  }, [])

  // Restore active job after navigation / refresh
  useEffect(() => {
    if (!enabled) {
      applyJobRef.current(null)
      return
    }

    let cancelled = false

    ;(async () => {
      try {
        const storedId = readStoredBankImportJobId()
        if (storedId) {
          try {
            const storedJob = await bankEntryImportApi.getBankEntryImportJob(storedId)
            if (cancelled) return
            if (isBankImportJobActive(storedJob.status)) {
              trackingStartedAtRef.current = Date.now()
              applyJobRef.current(storedJob)
              if (isBankImportNeedsMapping(storedJob.status)) {
                notifyMappingRef.current(storedJob)
              }
              return
            }
            applyJobRef.current(storedJob)
            if (isBankImportJobTerminal(storedJob.status)) {
              notifyTerminalRef.current(storedJob)
            }
            return
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return
            writeStoredBankImportJobId(null)
          }
        }

        const active = await bankEntryImportApi.listBankEntryImportJobs(
          { page: 1, limit: 1, status: BANK_IMPORT_ACTIVE_STATUS_QUERY },
        )
        if (cancelled) return
        const first = active.items[0]
        if (first && isBankImportJobActive(first.status)) {
          trackingStartedAtRef.current = Date.now()
          applyJobRef.current(first)
          if (isBankImportNeedsMapping(first.status)) {
            notifyMappingRef.current(first)
          }
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return
        // Silent restore failures
      }
    })()

    return () => {
      cancelled = true
    }
  }, [enabled, user?.id])

  // Visibility-aware polling
  useEffect(() => {
    if (!enabled || !job || !isBankImportJobActive(job.status)) return

    let timer: number | null = null
    let aborted = false
    const ac = { current: new AbortController() }

    const schedule = () => {
      if (aborted) return
      const delay = bankImportPollIntervalMs(
        trackingStartedAtRef.current,
        jobRef.current?.status,
      )
      timer = window.setTimeout(() => {
        void tick()
      }, delay)
    }

    const tick = async () => {
      if (aborted) return
      if (document.visibilityState === 'hidden') {
        schedule()
        return
      }
      const jobId = jobRef.current?.jobId
      if (!jobId) return
      ac.current.abort()
      ac.current = new AbortController()
      try {
        const next = await bankEntryImportApi.getBankEntryImportJob(jobId, ac.current.signal)
        if (aborted) return
        applyJob(next)
        if (isBankImportJobTerminal(next.status)) {
          notifyTerminal(next)
          return
        }
        if (isBankImportNeedsMapping(next.status)) {
          notifyMapping(next)
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') {
          /* ignore */
        } else if (!(e instanceof ApiError && (e.status === 401 || e.status === 403))) {
          // Keep polling on transient errors
        }
      }
      schedule()
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void tick()
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    schedule()

    return () => {
      aborted = true
      if (timer != null) window.clearTimeout(timer)
      ac.current.abort()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [enabled, job?.jobId, job?.status, applyJob, notifyTerminal, notifyMapping])

  const cancelActiveJob = useCallback(async () => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const next = await bankEntryImportApi.cancelBankEntryImportJob(current.jobId)
      applyJob(next)
      notifyTerminal(next)
    } catch (e) {
      toast(messageFromApi(e, 'Could not cancel import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, notifyTerminal, toast])

  const retryActiveJob = useCallback(async (mode: 'failed_only' | 'full' = 'failed_only') => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const next = await bankEntryImportApi.retryBankEntryImportJob(current.jobId, mode)
      trackingStartedAtRef.current = Date.now()
      notifiedTerminalIdRef.current = null
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Import retry queued', 'info')
    } catch (e) {
      toast(messageFromApi(e, 'Could not retry import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resumeActiveJob = useCallback(async () => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const next = await bankEntryImportApi.resumeBankEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Import resumed', 'info')
    } catch (e) {
      toast(messageFromApi(e, 'Could not resume import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resolveAndResume = useCallback(async (mappings: ResolveBankMapping[]) => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const unresolved = await bankEntryImportApi.resolveBanks(current.jobId, mappings)
      if (unresolved.unresolvedBanks.length > 0) {
        const refreshed = await bankEntryImportApi.getBankEntryImportJob(current.jobId)
        applyJob(refreshed)
        toast(
          `${unresolved.unresolvedBanks.length} Bank Type value(s) still need mapping`,
          'warning',
        )
        return
      }
      const next = await bankEntryImportApi.resumeBankEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Bank mapping saved — import resumed', 'info')
      setSummaryOpen(false)
    } catch (e) {
      toast(messageFromApi(e, 'Could not resolve bank mapping'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resolveVendorsAndResume = useCallback(async (payload: {
    mappings?: Array<{ alias: string; vendorId: string }>
    secondarySiteMappings?: Array<{ alias: string; secondarySiteId: string }>
    investorMappings?: Array<{ alias: string; investorId: string }>
  }) => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const result = await bankEntryImportApi.resolveVendors(current.jobId, payload)
      const leftover =
        result.unresolvedVendors.length +
        (result.unresolvedSecondarySites?.length ?? 0) +
        (result.unresolvedInvestors?.length ?? 0)
      if (leftover > 0) {
        const refreshed = await bankEntryImportApi.getBankEntryImportJob(current.jobId)
        applyJob(refreshed)
        toast(`${leftover} name(s) still need mapping`, 'warning')
        return
      }
      const next = await bankEntryImportApi.resumeBankEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Party mapping saved — import resumed', 'info')
      setSummaryOpen(false)
    } catch (e) {
      toast(messageFromApi(e, 'Could not resolve party mapping'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resolveCategoriesAndResume = useCallback(async (payload: {
    categoryMappings: Array<{ alias: string; categoryId: string }>
    subCategoryMappings: Array<{
      particularAlias: string
      alias: string
      categoryId: string
      subCategoryId: string
    }>
  }) => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const result = await bankEntryImportApi.resolveCategories(current.jobId, payload)
      const leftover =
        result.unresolvedCategories.length + result.unresolvedSubCategories.length
      if (leftover > 0) {
        const refreshed = await bankEntryImportApi.getBankEntryImportJob(current.jobId)
        applyJob(refreshed)
        toast(`${leftover} category value(s) still need mapping`, 'warning')
        return
      }
      const next = await bankEntryImportApi.resumeBankEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Category mapping saved — import resumed', 'info')
      setSummaryOpen(false)
    } catch (e) {
      toast(messageFromApi(e, 'Could not resolve category mapping'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const downloadImportLog = useCallback(async () => {
    const current = jobRef.current
    if (!current) return
    try {
      const { downloadBlob } = await import('../lib/downloadBlob')
      // Prefer log endpoint; Backend falls back to rebuilding Success+Failed sheets.
      const result = current.logFileId
        ? await bankEntryImportApi.downloadBankEntryImportLog(current.jobId)
        : await bankEntryImportApi.downloadBankEntryImportErrors(current.jobId)
      downloadBlob(result.blob, result.filename || `bank-entry-import-log-${current.jobId}.xlsx`)
    } catch (e) {
      toast(messageFromApi(e, 'Could not download import log'), 'error')
      throw e
    }
  }, [toast])

  const hasActiveJob = !!job && isBankImportJobActive(job.status)
  const canStartImport = canMutate && !hasActiveJob

  const value = useMemo<BankEntryImportContextValue>(() => ({
    job,
    tracking: hasActiveJob,
    summaryOpen,
    setSummaryOpen,
    hasActiveJob,
    canStartImport,
    trackJob,
    clearJob,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    resolveVendorsAndResume,
    resolveCategoriesAndResume,
    downloadImportLog,
    downloadErrorReport: downloadImportLog,
    downloadLogReport: downloadImportLog,
    subscribeTerminal,
  }), [
    job,
    hasActiveJob,
    summaryOpen,
    canStartImport,
    trackJob,
    clearJob,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    resolveVendorsAndResume,
    resolveCategoriesAndResume,
    downloadImportLog,
    subscribeTerminal,
  ])

  return (
    <BankEntryImportContext.Provider value={value}>
      {children}
    </BankEntryImportContext.Provider>
  )
}

export function useBankEntryImport(): BankEntryImportContextValue {
  const ctx = useContext(BankEntryImportContext)
  if (!ctx) {
    throw new Error('useBankEntryImport must be used within BankEntryImportProvider')
  }
  return ctx
}

/** Optional hook when provider may be absent (e.g. tests). */
export function useBankEntryImportOptional(): BankEntryImportContextValue | null {
  return useContext(BankEntryImportContext)
}
