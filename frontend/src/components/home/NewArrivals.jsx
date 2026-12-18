import { Link } from 'react-router-dom'
import { SectionHeading, TileSkeleton } from './ProductTile'
import { fallbackImage, productArtwork } from './storefrontArt'
import { FallbackImage } from '../ui/FallbackImage'
import { HeartIcon, StarIcon } from '../ui/icons'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { useProductSlice } from '../../hooks/useProductSlice'
import { formatCategory, formatCurrency } from '../../utilities/format'
import { cn } from '../../utilities/cn'

const WISHLIST_KEY = 'shopverse.wishlist'

/** Badges are derived from live catalogue data — never invented discounts. */
function badgeFor(product, index) {
  if (Number(product.stock) <= 0) return { label: 'Sold out', tone: 'bg-text/70' }
  if (Number(product.averageRating) >= 4.5) return { label: 'Top rated', tone: 'bg-primary' }
  if (Number(product.stock) <= 5) return { label: `Only ${product.stock} left`, tone: 'bg-warning' }
  if (index === 0) return { label: 'New', tone: 'bg-accent text-text' }
  return null
}

function Rating({ value }) {
  const rounded = Math.round(Number(value) || 0)

  return (
    <span className="flex items-center gap-1" aria-label={`Rated ${rounded} out of 5`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <StarIcon
          key={star}
          filled={star <= rounded}
          className={cn('h-3.5 w-3.5', star <= rounded ? 'text-primary' : 'text-border')}
        />
      ))}
      <span className="ml-1 text-xs text-muted">{(Number(value) || 0).toFixed(1)}</span>
    </span>
  )
}

function ArrivalCard({ product, index, wishlisted, onToggleWishlist }) {
  const badge = badgeFor(product, index)

  return (
    <article className="group relative flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-bg shadow-card transition-all duration-300 hover:-translate-y-1 hover:shadow-card-hover">
      {/* Duplicates the title link below, so it stays out of the a11y tree. */}
      <Link
        to={`/products/${product.id}`}
        tabIndex={-1}
        aria-hidden="true"
        className="block aspect-square w-full overflow-hidden"
      >
        <FallbackImage
          src={productArtwork(product)}
          fallbackSrc={fallbackImage(product.id)}
          alt={product.name}
          loading="lazy"
          className="h-full w-full bg-surface transition-transform duration-500 ease-out group-hover:scale-105"
        />
      </Link>

      {badge && (
        <span
          className={cn(
            'absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white',
            badge.tone,
          )}
        >
          {badge.label}
        </span>
      )}

      <button
        type="button"
        aria-label={wishlisted ? `Remove ${product.name} from wishlist` : `Save ${product.name}`}
        aria-pressed={wishlisted}
        onClick={onToggleWishlist}
        className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-bg/90 text-muted shadow-sm backdrop-blur-sm transition-colors hover:text-primary"
      >
        <HeartIcon filled={wishlisted} className={cn('h-4 w-4', wishlisted && 'text-primary')} />
      </button>

      <div className="flex flex-1 flex-col gap-1.5 p-4">
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-muted">
          {formatCategory(product.category)}
        </p>
        <h3 className="line-clamp-2 text-sm font-semibold text-text">
          <Link to={`/products/${product.id}`} className="transition-colors hover:text-primary">
            {product.name}
          </Link>
        </h3>
        <Rating value={product.averageRating} />
        <p className="mt-auto pt-2 text-lg font-extrabold text-text">
          {formatCurrency(product.price)}
        </p>
      </div>
    </article>
  )
}

/** Five freshest catalogue listings, straight from `GET /api/products`. */
export function NewArrivals() {
  const { status, data } = useProductSlice({ limit: 5, sort: 'newest' })
  const [wishlist, setWishlist] = useLocalStorage(WISHLIST_KEY, [])
  const products = data.slice(0, 5)

  if (status === 'error' || (status === 'ready' && products.length === 0)) return null

  function toggle(productId) {
    setWishlist((current) => {
      const list = Array.isArray(current) ? current : []
      return list.includes(productId)
        ? list.filter((id) => id !== productId)
        : [...list, productId]
    })
  }

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        title="New arrivals"
        subtitle="The latest listings from our merchants, refreshed as they go live."
        to="/catalogue?sort=newest"
      />

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
        {status === 'loading'
          ? [0, 1, 2, 3, 4].map((index) => (
              <TileSkeleton key={index} className="h-[320px] rounded-2xl" />
            ))
          : products.map((product, index) => (
              <ArrivalCard
                key={product.id}
                product={product}
                index={index}
                wishlisted={Array.isArray(wishlist) && wishlist.includes(product.id)}
                onToggleWishlist={() => toggle(product.id)}
              />
            ))}
      </div>
    </section>
  )
}
