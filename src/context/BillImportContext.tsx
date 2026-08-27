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
import type { BillImportJobDto, ResolveAgencyMappings } from '../api/billImportTypes'
import { BILL_IMPORT_ACTIVE_STATUS_QUERY, countUnresolvedAgencies } from '../api/billImportTypes'
import * as billImportApi from '../api/resources/billImport'
import { ApiError } from '../api/client'
import { isApiEnabled } from '../config/env'
import { useAuth } from './AuthContext'
import { canImport, canWriteBills } from '../lib/permissions'
import { importUploadErrorMessage } from '../lib/apiErrors'
import { useToast } from '../components/Toast'
import {
  billImportPollIntervalMs,
  billImportSummaryMessage,
  billImportToastKind,
  isBillImportJobActive,
  isBillImportJobTerminal,
  isBillImportNeedsMapping,
  readStoredBillImportJobId,
  writeStoredBillImportJobId,
} from '../lib/billImportPoll'

type TerminalListener = (job: BillImportJobDto) => void

interface BillImportContextValue {
  job: BillImportJobDto | null
  tracking: boolean
  summaryOpen: boolean
  setSummaryOpen: (open: boolean) => void
  /** True when viewing a finished job from history (modal only — no toast / progress pill). */
  historyPreview: boolean
  hasActiveJob: boolean
  canStartImport: boolean
  trackJob: (job: BillImportJobDto) => void
  /** Open import details modal for a history job without toast or floating progress. */
  openJobSummary: (job: BillImportJobDto) => void
  clearJob: () => void
  cancelActiveJob: () => Promise<void>
  retryActiveJob: (mode?: 'failed_only' | 'full') => Promise<void>
  resumeActiveJob: () => Promise<void>
  resolveAndResume: (mappings: ResolveAgencyMappings) => Promise<void>
  downloadImportLog: () => Promise<void>
  subscribeTerminal: (listener: TerminalListener) => () => void
}

const BillImportContext = createContext<BillImportContextValue | null>(null)

export function BillImportProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { toast } = useToast()
  const [job, setJob] = useState<BillImportJobDto | null>(null)
  const [summaryOpen, setSummaryOpen] = useState(false)
  const [historyPreview, setHistoryPreview] = useState(false)
  const trackingStartedAtRef = useRef<number>(Date.now())
  const notifiedTerminalIdRef = useRef<string | null>(null)
  const notifiedMappingIdRef = useRef<string | null>(null)
  const terminalListenersRef = useRef(new Set<TerminalListener>())
  const jobRef = useRef<BillImportJobDto | null>(null)

  const enabled = isApiEnabled() && canImport(user)
  const canMutate = enabled && canWriteBills(user)

  useEffect(() => {
    jobRef.current = job
  }, [job])

  const applyJob = useCallback((next: BillImportJobDto | null) => {
    setJob(next)
    jobRef.current = next
    if (next && isBillImportJobActive(next.status)) {
      writeStoredBillImportJobId(next.jobId)
    } else if (!next || isBillImportJobTerminal(next.status)) {
      writeStoredBillImportJobId(null)
    }
  }, [])

  const notifyTerminal = useCallback((next: BillImportJobDto) => {
    if (notifiedTerminalIdRef.current === next.jobId) return
    notifiedTerminalIdRef.current = next.jobId
    toast(billImportSummaryMessage(next), billImportToastKind(next.status))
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
        writeStoredBillImportJobId(null)
        setSummaryOpen(false)
        notifiedTerminalIdRef.current = null
        notifiedMappingIdRef.current = null
      }
    }, 3_000)
  }, [toast])

  const notifyMapping = useCallback((next: BillImportJobDto) => {
    // Toast once; do not auto-open modal (user opens via "Map parties" on the pill).
    if (notifiedMappingIdRef.current === next.jobId) return
    notifiedMappingIdRef.current = next.jobId
    toast(billImportSummaryMessage(next), 'warning')
  }, [toast])

  const applyJobRef = useRef(applyJob)
  const notifyTerminalRef = useRef(notifyTerminal)
  const notifyMappingRef = useRef(notifyMapping)
  applyJobRef.current = applyJob
  notifyTerminalRef.current = notifyTerminal
  notifyMappingRef.current = notifyMapping

  const trackJob = useCallback((next: BillImportJobDto) => {
    trackingStartedAtRef.current = Date.now()
    notifiedTerminalIdRef.current = null
    setHistoryPreview(false)
    if (!isBillImportNeedsMapping(next.status)) {
      notifiedMappingIdRef.current = null
    }
    applyJob(next)
    if (isBillImportJobTerminal(next.status)) {
      notifyTerminal(next)
    } else if (isBillImportNeedsMapping(next.status)) {
      notifyMapping(next)
    }
  }, [applyJob, notifyTerminal, notifyMapping])

  /** History file click: modal only — no toast, pill, or auto-dismiss. */
  const openJobSummary = useCallback((next: BillImportJobDto) => {
    trackingStartedAtRef.current = Date.now()
    notifiedTerminalIdRef.current = next.jobId
    if (isBillImportNeedsMapping(next.status)) {
      notifiedMappingIdRef.current = next.jobId
    }
    setHistoryPreview(true)
    applyJob(next)
    setSummaryOpen(true)
  }, [applyJob])

  const clearJob = useCallback(() => {
    applyJob(null)
    setSummaryOpen(false)
    setHistoryPreview(false)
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
        const storedId = readStoredBillImportJobId()
        if (storedId) {
          try {
            const storedJob = await billImportApi.getBillImportJob(storedId)
            if (cancelled) return
            if (isBillImportJobActive(storedJob.status)) {
              trackingStartedAtRef.current = Date.now()
              applyJobRef.current(storedJob)
              if (isBillImportNeedsMapping(storedJob.status)) {
                notifyMappingRef.current(storedJob)
              }
              return
            }
            applyJobRef.current(storedJob)
            if (isBillImportJobTerminal(storedJob.status)) {
              notifyTerminalRef.current(storedJob)
            }
            return
          } catch (e) {
            if (e instanceof DOMException && e.name === 'AbortError') return
            writeStoredBillImportJobId(null)
          }
        }

        const active = await billImportApi.listBillImportJobs(
          { page: 1, limit: 1, status: BILL_IMPORT_ACTIVE_STATUS_QUERY },
        )
        if (cancelled) return
        const first = active.items[0]
        if (first && isBillImportJobActive(first.status)) {
          trackingStartedAtRef.current = Date.now()
          applyJobRef.current(first)
          if (isBillImportNeedsMapping(first.status)) {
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
    if (!enabled || !job || !isBillImportJobActive(job.status)) return
    if (isBillImportNeedsMapping(job.status)) return

    let timer: number | null = null
    let aborted = false
    const ac = { current: new AbortController() }

    const schedule = () => {
      if (aborted) return
      const delay = billImportPollIntervalMs(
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
        const next = await billImportApi.getBillImportJob(jobId, ac.current.signal)
        if (aborted) return
        applyJob(next)
        if (isBillImportJobTerminal(next.status)) {
          notifyTerminal(next)
          return
        }
        if (isBillImportNeedsMapping(next.status)) {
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
      const next = await billImportApi.cancelBillImportJob(current.jobId)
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
      const next = await billImportApi.retryBillImportJob(current.jobId, mode)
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
      const next = await billImportApi.resumeBillImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedMappingIdRef.current = null
      applyJob(next)
      toast('Import resumed', 'info')
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not resume import'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast])

  const resolveAndResume = useCallback(async (mappings: ResolveAgencyMappings) => {
    const current = jobRef.current
    if (!current || !canMutate) return
    try {
      const unresolved = await billImportApi.resolveAgencies(current.jobId, mappings)
      const remaining = countUnresolvedAgencies(unresolved.unresolvedMasters)
      if (remaining > 0) {
        const refreshed = await billImportApi.getBillImportJob(current.jobId)
        applyJob(refreshed)
        toast(`${remaining} party/site name(s) still need mapping`, 'warning')
        return
      }
      await billImportApi.resumeBillImportJob(current.jobId)
      trackingStartedAtRef.current = Date.now()
      notifiedTerminalIdRef.current = null
      notifiedMappingIdRef.current = null
      const refreshed = await billImportApi.getBillImportJob(current.jobId)
      applyJob(refreshed)
      setSummaryOpen(false)
      toast('Mappings saved — import resumed', 'info')
      if (isBillImportJobActive(refreshed.status) && !isBillImportNeedsMapping(refreshed.status)) {
        void billImportApi.getBillImportJob(current.jobId).then((latest) => {
          applyJob(latest)
          if (isBillImportJobTerminal(latest.status)) {
            notifyTerminal(latest)
          } else if (isBillImportNeedsMapping(latest.status)) {
            notifyMapping(latest)
          }
        }).catch(() => { /* polled on interval */ })
      }
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not resolve party mapping'), 'error')
      throw e
    }
  }, [canMutate, applyJob, toast, notifyTerminal, notifyMapping])

  const downloadImportLog = useCallback(async () => {
    const current = jobRef.current
    if (!current) return
    try {
      const { downloadBlob } = await import('../lib/downloadBlob')
      const result = await billImportApi.downloadBillImportLog(current.jobId)
      downloadBlob(result.blob, result.filename || `bill-import-log-${current.jobId}.xlsx`)
    } catch (e) {
      toast(importUploadErrorMessage(e, 'Could not download import log'), 'error')
      throw e
    }
  }, [toast])

  const hasActiveJob = !!job && isBillImportJobActive(job.status)
  const canStartImport = canMutate && !hasActiveJob

  const value = useMemo<BillImportContextValue>(() => ({
    job,
    tracking: hasActiveJob && !isBillImportNeedsMapping(job?.status ?? 'completed'),
    summaryOpen,
    setSummaryOpen,
    historyPreview,
    hasActiveJob,
    canStartImport,
    trackJob,
    openJobSummary,
    clearJob,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    downloadImportLog,
    subscribeTerminal,
  }), [
    job,
    hasActiveJob,
    summaryOpen,
    historyPreview,
    canStartImport,
    trackJob,
    openJobSummary,
    clearJob,
    cancelActiveJob,
    retryActiveJob,
    resumeActiveJob,
    resolveAndResume,
    downloadImportLog,
    subscribeTerminal,
  ])

  return (
    <BillImportContext.Provider value={value}>
      {children}
    </BillImportContext.Provider>
  )
}

export function useBillImport(): BillImportContextValue {
  const ctx = useContext(BillImportContext)
  if (!ctx) {
    throw new Error('useBillImport must be used within BillImportProvider')
  }
  return ctx
}

export function useBillImportOptional(): BillImportContextValue | null {
  return useContext(BillImportContext)
}
