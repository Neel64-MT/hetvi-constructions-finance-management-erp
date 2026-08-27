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
import type { CashEntryImportJobDto, ResolveMasterMappings } from '../api/cashEntryImportTypes'
import { CASH_IMPORT_ACTIVE_STATUS_QUERY } from '../api/cashEntryImportTypes'
import * as cashEntryImportApi from '../api/resources/cashEntryImport'
import { ApiError } from '../api/client'
import { isApiEnabled } from '../config/env'
import { useAuth } from './AuthContext'
import { canImport, canWriteFinance } from '../lib/permissions'
import { importUploadErrorMessage } from '../lib/apiErrors'
import { useToast } from '../components/Toast'
import {
  cashImportPollIntervalMs,
  cashImportSummaryMessage,
  cashImportToastKind,
  isCashImportJobActive,
  isCashImportJobTerminal,
  isCashImportNeedsMapping,
  readStoredCashImportJobId,
  writeStoredCashImportJobId,
} from '../lib/cashEntryImportPoll'

type TerminalListener = (job: CashEntryImportJobDto) => void

interface CashEntryImportContextValue {
  job: CashEntryImportJobDto | null
  tracking: boolean
  summaryOpen: boolean
  setSummaryOpen: (open: boolean) => void
  hasActiveJob: boolean
  canStartImport: boolean
  trackJob: (job: CashEntryImportJobDto) => void
  clearJob: () => void
  cancelActiveJob: () => Promise<void>
  retryActiveJob: (mode?: 'failed_only' | 'full') => Promise<void>
  resumeActiveJob: () => Promise<void>
  resolveAndResume: (mappings: ResolveMasterMappings) => Promise<void>
  downloadErrorReport: () => Promise<void>
  downloadLogReport: () => Promise<void>
  downloadImportLog: () => Promise<void>
  subscribeTerminal: (listener: TerminalListener) => () => void
}

const CashEntryImportContext = createContext<CashEntryImportContextValue | null>(null)

export function CashEntryImportProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [job, setJob] = useState<CashEntryImportJobDto | null>(null)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const trackingStartedAtRef = useRef<number>(Date.now())
  const notifiedTerminalIdRef = useRef<string | null>(null)
  const notifiedMappingIdRef = useRef<string | null>(null)
  const terminalListenersRef = useRef(new Set<TerminalListener>())
  const jobRef = useRef<CashEntryImportJobDto | null>(null)

  const enabled = isApiEnabled() && canImport(user)
  const canMutate = enabled && canWriteFinance(user)

  useEffect(() => {
    jobRef.current = job
  }, [job])

  const applyJob = useCallback((next: CashEntryImportJobDto | null) => {
    setJob(next)
    jobRef.current = next
    if (next && isCashImportJobActive(next.status)) {
      writeStoredCashImportJobId(next.jobId)
    } else if (!next || isCashImportJobTerminal(next.status)) {
      writeStoredCashImportJobId(null)
    }
  }, [])

  const notifyTerminal = useCallback((next: CashEntryImportJobDto) => {
    if (notifiedTerminalIdRef.current === next.jobId) return
    notifiedTerminalIdRef.current = next.jobId
    toast(cashImportSummaryMessage(next), cashImportToastKind(next.status))
    setSummaryOpen(true)
    for (const listener of terminalListenersRef.current) {
      try {
        listener(next)
      } catch {
        /* ignore */
      }
    }
    if (next.failedCount > 0) return
    if (next.status !== 'completed') return
    window.setTimeout(() => {
      if (jobRef.current?.jobId === next.jobId && jobRef.current.status === 'completed' && jobRef.current.failedCount === 0) {
        setJob(null)
        jobRef.current = null
        writeStoredCashImportJobId(null)
        setSummaryOpen(false)
        notifiedTerminalIdRef.current = null
        notifiedMappingIdRef.current = null
      }
    }, 3_000)
  }, [toast])

  const notifyMapping = useCallback((next: CashEntryImportJobDto) => {
    // Toast once; do not auto-open modal (user opens via Map on the progress pill).
    if (notifiedMappingIdRef.current === next.jobId) return
    notifiedMappingIdRef.current = next.jobId
    toast(cashImportSummaryMessage(next), 'warning')
  }, [toast])

  const applyJobRef = useRef(applyJob)
  const notifyTerminalRef = useRef(notifyTerminal)
  const notifyMappingRef = useRef(notifyMapping)
  applyJobRef.current = applyJob
  notifyTerminalRef.current = notifyTerminal
  notifyMappingRef.current = notifyMapping

  const trackJob = useCallback((next: CashEntryImportJobDto) => {
    trackingStartedAtRef.current = Date.now()
    notifiedTerminalIdRef.current = null
    if (!isCashImportNeedsMapping(next.status)) {
      notifiedMappingIdRef.current = null
    }
    applyJob(next)
    if (isCashImportJobTerminal(next.status)) {
      notifyTerminal(next)
    } else if (isCashImportNeedsMapping(next.status)) {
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

  useEffect(() => {
    if (!enabled) {
      applyJobRef.current(null)
      return
    }

    let cancelled = false

    ;(async () => {
      try {
        const storedId = readStoredCashImportJobId()
        if (storedId) {
          try {
            const storedJob = await cashEntryImportApi.getCashEntryImportJob(storedId)
            if (cancelled) return
            if (isCashImportJobActive(storedJob.status)) {
              trackingStartedAtRef.current = Date.now()
              applyJobRef.current(storedJob)
              if (isCashImportNeedsMapping(storedJob.status)) {
                notifyMappingRef.current(storedJob)
              }
              return
            }
            applyJobRef.current(storedJob)
            if (isCashImportJobTerminal(storedJob.status)) {
              notifyTerminalRef.current(storedJob)
            }
            return
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return
            writeStoredCashImportJobId(null)
          }
        }

        const active = await cashEntryImportApi.listCashEntryImportJobs(
          { page: 1, limit: 1, status: CASH_IMPORT_ACTIVE_STATUS_QUERY },
        )
        if (cancelled) return
        const first = active.items[0]
        if (first && isCashImportJobActive(first.status)) {
          trackingStartedAtRef.current = Date.now()
          applyJobRef.current(first)
          if (isCashImportNeedsMapping(first.status)) {
            notifyMappingRef.current(first)
          }
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') return
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return
      }
    })()

    return () => {
      cancelled = true
    }
  }, [enabled, user?.id])

  useEffect(() => {
    if (!enabled || !job || !isCashImportJobActive(job.status)) return
    if (isCashImportNeedsMapping(job.status)) return

    let timer: number | null = null
    let aborted = false
    const ac = { current: new AbortController() }

    const schedule = () => {
      if (aborted) return
      const delay = cashImportPollIntervalMs(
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
        const next = await cashEntryImportApi.getCashEntryImportJob(jobId, ac.current.signal)
        if (aborted) return
        applyJob(next)
        if (isCashImportJobTerminal(next.status)) {
          notifyTerminal(next)
          return
        }
        if (isCashImportNeedsMapping(next.status)) {
          notifyMapping(next)
          return
        }
      } catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError') {
          /* ignore */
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
      const next = await cashEntryImportApi.cancelCashEntryImportJob(current.jobId)
      applyJob(next)
      notifyTerminal(next)
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not cancel import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, notifyTerminal, toast])

  const retryActiveJob = useCallback(async (mode: 'failed_only' | 'full' = 'failed_only') => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const next = await cashEntryImportApi.retryCashEntryImportJob(current.jobId, mode)
      trackingStartedAtRef.current = Date.now()
      notifiedTerminalIdRef.current = null
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Import retry queued', 'info')
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not retry import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resumeActiveJob = useCallback(async () => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const next = await cashEntryImportApi.resumeCashEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Import resumed', 'info')
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not resume import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resolveAndResume = useCallback(async (mappings: ResolveMasterMappings) => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const unresolved = await cashEntryImportApi.resolveMasters(current.jobId, mappings)
      const remaining =
        unresolved.unresolvedMasters.sites.length +
        unresolved.unresolvedMasters.vendors.length +
        unresolved.unresolvedMasters.employees.length
      if (remaining > 0) {
        const refreshed = await cashEntryImportApi.getCashEntryImportJob(current.jobId)
        applyJob(refreshed)
        toast(`${remaining} master value(s) still need mapping`, 'warning')
        return
      }
      await cashEntryImportApi.resumeCashEntryImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedTerminalIdRef.current = null
      notifiedMappingIdRef.current = null
      const refreshed = await cashEntryImportApi.getCashEntryImportJob(current.jobId)
      applyJob(refreshed)
      setSummaryOpen(false)
      toast('Master mapping saved — import resumed', 'info')
      // Kick an immediate poll so fast jobs reach terminal without waiting for the interval.
      if (isCashImportJobActive(refreshed.status) && !isCashImportNeedsMapping(refreshed.status)) {
        void cashEntryImportApi.getCashEntryImportJob(current.jobId).then((latest) => {
          applyJob(latest)
          if (isCashImportJobTerminal(latest.status)) {
            notifyTerminal(latest)
          } else if (isCashImportNeedsMapping(latest.status)) {
            notifyMapping(latest)
          }
        }).catch(() => { /* polled on interval */ })
      }
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not resolve master mapping'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast, notifyTerminal, notifyMapping])

  const downloadImportLog = useCallback(async () => {
    const current = jobRef.current
    if (!current) return
    try {
      const { downloadBlob } = await import('../lib/downloadBlob')
      const result = current.logFileId
        ? await cashEntryImportApi.downloadCashEntryImportLog(current.jobId)
        : await cashEntryImportApi.downloadCashEntryImportErrors(current.jobId)
      downloadBlob(result.blob, result.filename || `cash-entry-import-log-${current.jobId}.xlsx`)
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not download import log'), 'error')
      throw e
    }
  }, [toast])

  const hasActiveJob = !!job && isCashImportJobActive(job.status)
  const canStartImport = canMutate && !hasActiveJob

  const value = useMemo<CashEntryImportContextValue>(() => ({
    job,
    tracking: hasActiveJob && !isCashImportNeedsMapping(job?.status ?? 'completed'),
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
    downloadImportLog,
    subscribeTerminal,
  ])

  return (
    <CashEntryImportContext.Provider value={value}>
      {children}
    </CashEntryImportContext.Provider>
  )
}

export function useCashEntryImport(): CashEntryImportContextValue {
  const ctx = useContext(CashEntryImportContext)
  if (!ctx) {
    throw new Error('useCashEntryImport must be used within CashEntryImportProvider')
  }
  return ctx
}

export function useCashEntryImportOptional(): CashEntryImportContextValue | null {
  return useContext(CashEntryImportContext)
}
