import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CloseIcon, FilterIcon } from '../ui/icons'
import { fetchProducts } from '../../services/productApi'
import { formatCategory } from '../../utilities/format'
import { cn } from '../../utilities/cn'

const SORT_OPTIONS = [
  { value: 'newest', label: 'Newest first' },
  { value: 'price_asc', label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
  { value: 'name_asc', label: 'Name: A to Z' },
  { value: 'rating', label: 'Top rated' },
]

const RATING_OPTIONS = [
  { value: '4', label: '4★ & up' },
  { value: '3', label: '3★ & up' },
  { value: '2', label: '2★ & up' },
  { value: '1', label: '1★ & up' },
]

const CONTROL = 'h-8 rounded-full border border-border bg-bg px-3 text-xs text-text transition-colors hover:border-muted/60 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20'

// Options are derived from a lightweight lookup the first time the bar
// becomes visible in a session view.
function useFacetOptions(enabled) {
  const [facets, setFacets] = useState({ categories: [], brands: [] })

  useEffect(() => {
    if (!enabled) return undefined
    let cancelled = false

    fetchProducts({ page: 1, limit: 100 })
      .then((result) => {
        if (cancelled) return
        const items = result?.data ?? []
        setFacets({
          categories: [...new Set(items.map((item) => item.category))].filter(Boolean).sort(),
          brands: [...new Set(items.map((item) => item.brand))].filter(Boolean).sort(),
        })
      })
      .catch(() => {})

    return () => {
      cancelled = true
    }
  }, [enabled])

  return facets
}

function Chip({ label, onRemove }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 py-1 pl-2.5 pr-1 text-xs font-medium text-primary">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter: ${label}`}
        className="rounded-full p-0.5 transition-colors hover:bg-primary/20"
      >
        <CloseIcon className="h-3 w-3" />
      </button>
    </span>
  )
}

/**
 * Compact filter strip that sits directly under the navbar. It is deliberately
 * dense (single row, minimal padding) and only renders once the shopper has
 * searched for something — all state lives in the URL query string.
 */
export function FilterBar() {
  const [params, setParams] = useSearchParams()

  const keyword = params.get('keyword') ?? ''
  const category = params.get('category') ?? ''
  const brand = params.get('brand') ?? ''
  const minPrice = params.get('minPrice') ?? ''
  const maxPrice = params.get('maxPrice') ?? ''
  const minRating = params.get('minRating') ?? ''
  const sort = params.get('sort') ?? 'newest'

  const isVisible = Boolean(keyword || category || brand)
  const facets = useFacetOptions(isVisible)
  // A value coming from the URL must stay selectable even if the lookup
  // has not returned it (or has not finished yet).
  const categories = [...new Set([...facets.categories, category].filter(Boolean))].sort()
  const brands = [...new Set([...facets.brands, brand].filter(Boolean))].sort()

  const [priceDraft, setPriceDraft] = useState({ minPrice, maxPrice })
  const [syncedPrice, setSyncedPrice] = useState({ minPrice, maxPrice })

  // Adjusting during render (rather than in an effect) keeps the draft inputs
  // in step with price bounds that changed in the URL — chip removal, reset.
  if (syncedPrice.minPrice !== minPrice || syncedPrice.maxPrice !== maxPrice) {
    setSyncedPrice({ minPrice, maxPrice })
    setPriceDraft({ minPrice, maxPrice })
  }

  if (!isVisible) return null

  function update(changes) {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([key, value]) => {
      if (value) next.set(key, value)
      else next.delete(key)
    })
    next.delete('page')
    setParams(next, { replace: true })
  }

  function applyPrice(event) {
    event.preventDefault()
    update(priceDraft)
  }

  function clearAll() {
    const next = new URLSearchParams()
    if (keyword) next.set('keyword', keyword)
    setParams(next, { replace: true })
  }

  const chips = [
    category && { key: 'category', label: formatCategory(category) },
    brand && { key: 'brand', label: brand },
    minPrice && { key: 'minPrice', label: `Min $${minPrice}` },
    maxPrice && { key: 'maxPrice', label: `Max $${maxPrice}` },
    minRating && { key: 'minRating', label: `${minRating}★ & up` },
  ].filter(Boolean)

  return (
    <div className="animate-slide-down w-full border-b border-border bg-surface/70 backdrop-blur-sm">
      <form
        onSubmit={applyPrice}
        className="no-scrollbar flex w-full items-center gap-2 overflow-x-auto px-4 py-2 sm:px-6 lg:px-8"
      >
        <FilterIcon className="h-4 w-4 shrink-0 text-muted" aria-hidden="true" />

        <select
          aria-label="Category"
          value={category}
          onChange={(event) => update({ category: event.target.value })}
          className={cn(CONTROL, 'shrink-0')}
        >
          <option value="">All categories</option>
          {categories.map((value) => (
            <option key={value} value={value}>
              {formatCategory(value)}
            </option>
          ))}
        </select>

        <select
          aria-label="Brand"
          value={brand}
          onChange={(event) => update({ brand: event.target.value })}
          className={cn(CONTROL, 'shrink-0')}
        >
          <option value="">All brands</option>
          {brands.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>

        <select
          aria-label="Minimum rating"
          value={minRating}
          onChange={(event) => update({ minRating: event.target.value })}
          className={cn(CONTROL, 'shrink-0')}
        >
          <option value="">Any rating</option>
          {RATING_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort by"
          value={sort}
          onChange={(event) => update({ sort: event.target.value === 'newest' ? '' : event.target.value })}
          className={cn(CONTROL, 'shrink-0')}
        >
          {SORT_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>

        <input
          aria-label="Min price"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder="Min $"
          value={priceDraft.minPrice}
          onChange={(event) =>
            setPriceDraft((draft) => ({ ...draft, minPrice: event.target.value }))
          }
          className={cn(CONTROL, 'w-24 shrink-0')}
        />
        <input
          aria-label="Max price"
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          placeholder="Max $"
          value={priceDraft.maxPrice}
          onChange={(event) =>
            setPriceDraft((draft) => ({ ...draft, maxPrice: event.target.value }))
          }
          className={cn(CONTROL, 'w-24 shrink-0')}
        />

        <button
          type="submit"
          className="h-8 shrink-0 rounded-full bg-primary px-3 text-xs font-medium text-white transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        >
          Apply
        </button>

        {chips.length > 0 && (
          <>
            <span className="h-4 w-px shrink-0 bg-border" aria-hidden="true" />
            {chips.map((chip) => (
              <Chip key={chip.key} label={chip.label} onRemove={() => update({ [chip.key]: '' })} />
            ))}
            <button
              type="button"
              onClick={clearAll}
              className="shrink-0 text-xs font-medium text-muted underline-offset-2 hover:text-primary hover:underline"
            >
              Clear all
            </button>
          </>
        )}
      </form>
    </div>
  )
}
