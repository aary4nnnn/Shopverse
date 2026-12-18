import { useEffect, useState } from 'react'
import { fetchProducts } from '../services/productApi'

/**
 * Live product counts per category for the homepage category row. Each
 * request asks for a single row and reads the `total` from the paginated
 * envelope, so no extra endpoint is needed.
 */
export function useCategoryCounts(slugs) {
  const [counts, setCounts] = useState({})
  const key = slugs.join(',')

  useEffect(() => {
    let cancelled = false

    Promise.all(
      key.split(',').map(async (slug) => {
        try {
          const result = await fetchProducts({ page: 1, limit: 1, category: slug })
          return [slug, Number(result?.total) || 0]
        } catch {
          return [slug, null]
        }
      }),
    ).then((entries) => {
      if (!cancelled) setCounts(Object.fromEntries(entries))
    })

    return () => {
      cancelled = true
    }
  }, [key])

  return counts
}
