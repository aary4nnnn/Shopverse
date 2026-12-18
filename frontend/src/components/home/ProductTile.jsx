import { Link } from 'react-router-dom'
import { ProductImage } from '../catalogue/ProductCard'
import { formatCategory, formatCurrency } from '../../utilities/format'
import { cn } from '../../utilities/cn'

/** Shared section heading with an optional "view all" link. */
export function SectionHeading({ title, subtitle, to, action = 'View all' }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h2 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1.5 max-w-xl text-sm text-muted">{subtitle}</p>}
      </div>
      {to && (
        <Link
          to={to}
          className="group inline-flex items-center gap-1 text-sm font-semibold text-primary"
        >
          {action}
          <span className="transition-transform duration-200 group-hover:translate-x-1">→</span>
        </Link>
      )}
    </div>
  )
}

/**
 * Edge-to-edge product tile for the homepage bento grids: the whole tile is a
 * single link, the image fills it, and the details float over a gradient so
 * tiles of any aspect ratio stay visually consistent.
 */
export function ProductTile({ product, className, compact = false, rank }) {
  return (
    <Link
      to={`/products/${product.id}`}
      className={cn(
        'group relative block h-full w-full overflow-hidden bg-surface',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary',
        className,
      )}
    >
      <ProductImage
        product={product}
        className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-[1.07]"
        iconClassName="h-10 w-10"
      />

      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent opacity-90 transition-opacity duration-300 group-hover:opacity-100" />

      {rank && (
        <span className="absolute left-4 top-4 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-sm font-extrabold text-[#1C1512]">
          {rank}
        </span>
      )}

      {Number(product.stock) <= 0 && (
        <span className="absolute right-4 top-4 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-white backdrop-blur-sm">
          Sold out
        </span>
      )}

      <div className={cn('absolute inset-x-0 bottom-0 text-white', compact ? 'p-3' : 'p-5')}>
        <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-white/70">
          {formatCategory(product.category)}
        </p>
        <h3
          className={cn(
            'mt-1 line-clamp-2 font-bold leading-snug',
            compact ? 'text-sm' : 'text-base sm:text-lg',
          )}
        >
          {product.name}
        </h3>
        <p className={cn('mt-1 font-extrabold', compact ? 'text-sm' : 'text-lg')}>
          {formatCurrency(product.price)}
        </p>
      </div>
    </Link>
  )
}

export function TileSkeleton({ className }) {
  return <div aria-hidden="true" className={cn('animate-pulse bg-surface', className)} />
}
