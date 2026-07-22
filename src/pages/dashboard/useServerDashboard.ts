import { useCallback, useRef, useState } from 'react'
import { ApiError } from '../../api/client'
import type { DashboardSummary } from '../../api/dashboardTypes'
import * as dashboardApi from '../../api/resources/dashboard'
import { fieldErrorsFromApi, messageFromApi } from '../../lib/apiErrors'

const EMPTY_SUMMARY: DashboardSummary = {
  totalBankBalance: 0,
  bankAccountCount: 0,
  totalCashBalance: 0,
  cashEntryCount: 0,
  openBillReceivable: 0,
  openReceivableCount: 0,
}

export function useServerDashboard() {
  const [summary, setSummary] = useState<DashboardSummary>(EMPTY_SUMMARY)
  const [loading, setLoading] = useState(false)
  const refreshRef = useRef(0)

  const refresh = useCallback(async () => {
    const token = ++refreshRef.current
    setLoading(true)
    try {
      const data = await dashboardApi.getDashboardSummary()
      if (token !== refreshRef.current) return
      setSummary(data)
    } finally {
      if (token === refreshRef.current) setLoading(false)
    }
  }, [])

  const parseApiError = useCallback((e: unknown) => ({
    fieldErrors: fieldErrorsFromApi(e),
    message: messageFromApi(e),
    status: e instanceof ApiError ? e.status : 0,
  }), [])

  return {
    summary,
    loading,
    refresh,
    parseApiError,
  }
}
