import { Link } from 'react-router-dom'
import { ProductCard, ProductCardSkeleton } from './ProductCard'
import { useProductSlice } from '../../hooks/useProductSlice'
import { formatCategory } from '../../utilities/format'

/**
 * Most tiles the section ever shows. One extra is fetched so the rail still
 * fills up after the current product is filtered out of its own suggestions.
 */
const MAX_SIMILAR = 8

/**
 * "You May Also Like" shelf on the product detail page: other live listings
 * from the same category, reusing `GET /api/products?category=` through
 * {@link useProductSlice}. The section is self-hiding — a missing category, a
 * failed request, or a category whose only listing is the current product all
 * render nothing, so the page never shows an empty shelf.
 */
export function SimilarProducts({ category, currentProductId }) {
  const trimmedCategory = String(category ?? '').trim()
  const { status, data } = useProductSlice({
    limit: MAX_SIMILAR + 1,
    sort: 'newest',
    category: trimmedCategory || undefined,
  })

  if (!trimmedCategory) return null

  const products = data
    .filter((product) => product.id !== currentProductId)
    .slice(0, MAX_SIMILAR)

  if (status === 'error' || (status === 'ready' && products.length === 0)) return null

  return (
    <section aria-labelledby="similar-products-heading" className="border-t border-border pt-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2
            id="similar-products-heading"
            className="text-xl font-extrabold tracking-tight text-text sm:text-2xl"
          >
            You May Also Like
          </h2>
          <p className="mt-1.5 text-sm text-muted">More from {formatCategory(trimmedCategory)}</p>
        </div>

        <Link
          to={`/catalogue?category=${encodeURIComponent(trimmedCategory)}`}
          className="group inline-flex items-center gap-1 text-sm font-semibold text-primary"
        >
          View all
          <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {status === 'loading'
          ? [0, 1, 2, 3].map((index) => <ProductCardSkeleton key={index} />)
          : products.map((product) => <ProductCard key={product.id} product={product} />)}
      </div>
    </section>
  )
}
