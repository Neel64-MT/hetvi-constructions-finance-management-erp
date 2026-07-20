import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface PageLoadingContextValue {
  pageLoading: boolean
  setPageLoading: (loading: boolean) => void
}

const PageLoadingContext = createContext<PageLoadingContextValue | null>(null)

export function PageLoadingProvider({ children }: { children: ReactNode }) {
  const [pageLoading, setPageLoadingState] = useState(false)
  const location = useLocation()

  // Clear overlay when the route changes so a stuck loader cannot linger.
  useEffect(() => {
    setPageLoadingState(false)
  }, [location.pathname])

  const setPageLoading = useCallback((loading: boolean) => {
    setPageLoadingState(loading)
  }, [])

  const value = useMemo(
    () => ({ pageLoading, setPageLoading }),
    [pageLoading, setPageLoading],
  )

  return (
    <PageLoadingContext.Provider value={value}>
      {children}
    </PageLoadingContext.Provider>
  )
}

export function usePageLoading() {
  const ctx = useContext(PageLoadingContext)
  if (!ctx) {
    return {
      pageLoading: false,
      setPageLoading: (_: boolean) => {},
    }
  }
  return ctx
}

/** Keep the Layout inset in sync with a page's fetch `loading` flag. */
export function useSyncPageLoading(loading: boolean) {
  const { setPageLoading } = usePageLoading()
  useEffect(() => {
    setPageLoading(loading)
    return () => setPageLoading(false)
  }, [loading, setPageLoading])
}
