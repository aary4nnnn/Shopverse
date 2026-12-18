import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ClockIcon } from '../components/ui/icons'
import { ProductCard, ProductCardSkeleton } from '../components/catalogue/ProductCard'
import { useDebounce } from '../hooks/useDebounce'
import { useRecentSearches } from '../hooks/useRecentSearches'
import { fetchProducts } from '../services/productApi'
import { fetchSearchAlternatives, fetchTrendingSearches } from '../services/searchApi'
import { parseApiError } from '../utilities/apiError'
import { formatCategory, formatNumber } from '../utilities/format'

const PAGE_SIZE = 12
const EMPTY_RESULT = { data: [], total: 0, page: 1, pageSize: PAGE_SIZE }

/**
 * Public catalogue (User Story 3, FR-023–FR-026): anyone — logged in or not —
 * can search by keyword, filter by category and price range, sort, and page
 * through active products. The search box lives in the navbar and the filter
 * strip sits under it, so every query parameter is read from the URL here.
 * Out-of-stock items are shown with a badge rather than hidden.
 */
export function CataloguePage() {
  const gridRef = useRef(null)
  const [params, setParams] = useSearchParams()
  const { recentHistory, clearRecentSearches } = useRecentSearches()

  const keyword = params.get('keyword') ?? ''
  const category = params.get('category') ?? ''
  const brand = params.get('brand') ?? ''
  const minPrice = params.get('minPrice') ?? ''
  const maxPrice = params.get('maxPrice') ?? ''
  const minRating = params.get('minRating') ?? ''
  const sort = params.get('sort') || 'newest'
  const page = Math.max(1, Number(params.get('page')) || 1)

  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)
  const [rescue, setRescue] = useState({ alternatives: [], trending: [] })

  const debouncedKeyword = useDebounce(keyword, 350)

  // `loaded.key` records which query produced the data in state, so "is
  // loading" is derived rather than set synchronously inside the effect.
  const queryKey = JSON.stringify([
    page,
    debouncedKeyword,
    category,
    brand,
    minPrice,
    maxPrice,
    minRating,
    sort,
    reloadCount,
  ])

  useEffect(() => {
    let cancelled = false
    const [
      nextPage,
      nextKeyword,
      nextCategory,
      nextBrand,
      nextMin,
      nextMax,
      nextRating,
      nextSort,
    ] = JSON.parse(queryKey)

    async function run() {
      try {
        const result = await fetchProducts({
          page: nextPage,
          limit: PAGE_SIZE,
          keyword: nextKeyword || undefined,
          category: nextCategory || undefined,
          brand: nextBrand || undefined,
          minPrice: nextMin || undefined,
          maxPrice: nextMax || undefined,
          minRating: nextRating || undefined,
          sort: nextSort,
        })

        if (cancelled) return
        setLoaded({ key: queryKey, result, error: null })
      } catch (requestError) {
        if (cancelled) return
        setLoaded({
          key: queryKey,
          result: EMPTY_RESULT,
          error: parseApiError(requestError, 'Unable to load the catalogue.').message,
        })
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [queryKey])

  const isLoading = loaded?.key !== queryKey
  const result = loaded?.result ?? EMPTY_RESULT
  const error = loaded?.error ?? null

  const isEmpty = !isLoading && !error && result.total === 0

  // Rescue content is only fetched once a search has actually come back empty.
  useEffect(() => {
    if (!isEmpty) return undefined
    let cancelled = false

    Promise.all([
      debouncedKeyword
        ? fetchSearchAlternatives(debouncedKeyword, 6).catch(() => null)
        : Promise.resolve(null),
      fetchTrendingSearches(6).catch(() => null),
    ]).then(([alternatives, trending]) => {
      if (cancelled) return
      setRescue({ alternatives: alternatives?.data ?? [], trending: trending?.data ?? [] })
    })

    return () => {
      cancelled = true
    }
  }, [isEmpty, debouncedKeyword])

  const totalPages = Math.max(1, Math.ceil(result.total / (result.pageSize || PAGE_SIZE)))
  const rangeStart = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1
  const rangeEnd = Math.min(result.page * result.pageSize, result.total)

  const hasActiveFilters = Boolean(
    keyword || category || brand || minPrice || maxPrice || minRating,
  )

  const recentKeywords = recentHistory.map((entry) => entry.term).filter((term) => term !== keyword)

  const scrollToGrid = useCallback(() => {
    // Guarded: `scrollIntoView` is absent in some non-browser environments.
    if (typeof gridRef.current?.scrollIntoView === 'function') {
      gridRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }, [])

  function clearFilters() {
    setParams(new URLSearchParams(), { replace: true })
  }

  function goToPage(nextPage) {
    const bounded = Math.min(Math.max(1, nextPage), totalPages)
    const next = new URLSearchParams(params)
    if (bounded > 1) next.set('page', String(bounded))
    else next.delete('page')
    setParams(next)
    scrollToGrid()
  }

  function applyRecentSearch(term) {
    const next = new URLSearchParams(params)
    next.set('keyword', term)
    next.delete('page')
    setParams(next)
  }

  const headingSuffix = keyword
    ? `“${keyword}”`
    : brand
      ? brand
      : category
        ? formatCategory(category)
        : 'the full catalogue'

  /** Link target for a rescue suggestion — products deep-link, terms re-search. */
  function suggestionTarget(suggestion) {
    if (suggestion.type === 'product' && suggestion.id) return `/products/${suggestion.id}`

    const next = new URLSearchParams()
    if (suggestion.type === 'category' || suggestion.type === 'brand') {
      next.set(suggestion.type, suggestion.value ?? suggestion.term)
    } else {
      next.set('keyword', suggestion.term)
    }
    return `/catalogue?${next.toString()}`
  }

  return (
    <div className="w-full">
      <section className="mx-auto w-full max-w-7xl px-4 pt-8 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
          {keyword ? 'Results for ' : 'Browsing '}
          <span className="bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent">
            {headingSuffix}
          </span>
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          Products from independent merchants — search from the bar above and refine with the
          filters.
        </p>
      </section>

      <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        {recentKeywords.length > 0 && (
          <section className="mb-5 rounded-xl border border-border bg-surface/45 p-3.5">
            <div className="mb-2.5 flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-text">
                <ClockIcon className="h-4 w-4 text-muted" />
                Search history
              </h2>
              <button
                type="button"
                onClick={clearRecentSearches}
                className="text-xs font-medium text-muted underline-offset-2 hover:text-primary hover:underline"
              >
                Clear history
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {recentKeywords.map((term) => (
                <button
                  key={term}
                  type="button"
                  onClick={() => applyRecentSearch(term)}
                  className="inline-flex items-center rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-primary hover:text-primary"
                >
                  {term}
                </button>
              ))}
            </div>
          </section>
        )}

        <div
          ref={gridRef}
          className="flex flex-col gap-2 scroll-mt-28 sm:flex-row sm:items-center sm:justify-between"
        >
          <h2 className="text-lg font-semibold text-text">Products</h2>
          <p aria-live="polite" className="text-sm text-muted">
            {isLoading
              ? 'Loading products…'
              : result.total === 0
                ? 'No products found'
                : `Showing ${formatNumber(rangeStart)}–${formatNumber(rangeEnd)} of ${formatNumber(result.total)} product${result.total === 1 ? '' : 's'}`}
          </p>
        </div>

        {error ? (
          <div className="mt-6 flex flex-col items-center gap-4 rounded-xl border border-danger/30 bg-danger/5 px-6 py-12 text-center">
            <p className="text-sm font-medium text-danger">{error}</p>
            <Button variant="secondary" onClick={() => setReloadCount((count) => count + 1)}>
              Retry
            </Button>
          </div>
        ) : isLoading ? (
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: PAGE_SIZE }).map((_, index) => (
              <li key={index}>
                <ProductCardSkeleton />
              </li>
            ))}
          </ul>
        ) : result.data.length === 0 ? (
          <div className="mt-6 flex flex-col items-center gap-3 rounded-xl border border-border bg-surface/50 px-6 py-16 text-center">
            <span className="text-4xl" aria-hidden="true">
              🔍
            </span>
            <h3 className="text-base font-semibold text-text">No products match your filters</h3>
            <p className="max-w-md text-sm text-muted">
              Try a different keyword, widen your price range, or clear the filters to see the
              whole catalogue.
            </p>

            {rescue.alternatives.length > 0 && (
              <div className="mt-2 w-full max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Did you mean
                </p>
                <ul className="mt-2 flex flex-wrap justify-center gap-2">
                  {rescue.alternatives.map((suggestion) => (
                    <li key={`${suggestion.type}-${suggestion.id ?? suggestion.term}`}>
                      <Link
                        to={suggestionTarget(suggestion)}
                        className="inline-flex items-center rounded-full border border-border bg-bg px-3 py-1.5 text-xs font-medium text-text transition-colors hover:border-primary hover:text-primary"
                      >
                        {suggestion.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {rescue.trending.length > 0 && (
              <div className="mt-2 w-full max-w-xl">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  Trending right now
                </p>
                <ul className="mt-2 flex flex-wrap justify-center gap-2">
                  {rescue.trending.map((entry) => (
                    <li key={entry.term}>
                      <Link
                        to={`/catalogue?keyword=${encodeURIComponent(entry.term)}`}
                        className="inline-flex items-center rounded-full bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                      >
                        {entry.term}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {hasActiveFilters && (
              <Button variant="secondary" onClick={clearFilters}>
                Clear Filters
              </Button>
            )}
          </div>
        ) : (
          <ul className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {result.data.map((product, index) => (
              <li
                key={product.id}
                className="h-full animate-card-in"
                style={{ animationDelay: `${Math.min(index * 40, 280)}ms` }}
              >
                <ProductCard product={product} />
              </li>
            ))}
          </ul>
        )}

        {!error && !isLoading && totalPages > 1 && (
          <nav
            aria-label="Catalogue pagination"
            className="mt-8 flex items-center justify-center gap-2"
          >
            <Button
              variant="secondary"
              size="sm"
              onClick={() => goToPage(result.page - 1)}
              disabled={result.page <= 1}
            >
              Previous
            </Button>
            <span className="px-2 text-sm text-muted">
              Page {formatNumber(result.page)} of {formatNumber(totalPages)}
            </span>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => goToPage(result.page + 1)}
              disabled={result.page >= totalPages}
            >
              Next
            </Button>
          </nav>
        )}
      </section>
    </div>
  )
}
