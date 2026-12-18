import { useEffect, useState } from 'react'
import { fetchProducts } from '../services/productApi'
import { parseApiError } from '../utilities/apiError'

/**
 * Fetches one curated slice of the catalogue (no pagination) for the homepage
 * sections. Each section asks for exactly the number of tiles its layout can
 * show. `status` is derived from which query produced the data in state, so no
 * extra state update is needed when the query changes.
 */
export function useProductSlice({ limit = 6, sort = 'newest', category } = {}) {
  const [loaded, setLoaded] = useState(null)
  const queryKey = JSON.stringify([limit, sort, category ?? ''])

  useEffect(() => {
    let cancelled = false
    const [nextLimit, nextSort, nextCategory] = JSON.parse(queryKey)

    fetchProducts({
      page: 1,
      limit: nextLimit,
      sort: nextSort,
      category: nextCategory || undefined,
    })
      .then((result) => {
        if (cancelled) return
        setLoaded({ key: queryKey, data: result?.data ?? [], error: null })
      })
      .catch((error) => {
        if (cancelled) return
        setLoaded({
          key: queryKey,
          data: [],
          error: parseApiError(error, 'Unable to load products.').message,
        })
      })

    return () => {
      cancelled = true
    }
  }, [queryKey])

  const isLoading = loaded?.key !== queryKey
  const status = isLoading ? 'loading' : loaded.error ? 'error' : 'ready'

  return { status, data: isLoading ? [] : loaded.data, error: isLoading ? null : loaded.error }
}
