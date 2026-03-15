import { useState, useEffect, useCallback } from 'react'

/**
 * useApi - API call hook with mock data fallback.
 *
 * @param {Function} fetcher  - Async function that calls the real API
 * @param {Function} mockFn   - Function that returns mock data (used when API returns 404/501)
 * @param {Array}    deps     - Dependency array (re-fetches when deps change)
 * @param {boolean}  enabled  - Whether to fetch (default: true)
 */
export function useApi(fetcher, mockFn, deps = [], enabled = true) {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [isMock, setIsMock] = useState(false)

  const refresh = useCallback(async () => {
    if (!enabled) return
    setLoading(true)
    setError(null)
    try {
      const result = await fetcher()
      setData(result)
      setIsMock(false)
    } catch (err) {
      const status = err?.response?.status
      if (mockFn && (status === 404 || status === 501 || !err?.response)) {
        setData(mockFn())
        setIsMock(true)
      } else {
        setError(err)
      }
    } finally {
      setLoading(false)
    }
  }, [enabled, ...deps])

  useEffect(() => {
    refresh()
  }, [refresh])

  return { data, loading, error, isMock, refresh }
}
