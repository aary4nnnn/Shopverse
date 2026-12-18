import { useContext, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from '../ui/Badge'
import { BoxIcon, CartIcon } from '../ui/icons'
import { AuthContext } from '../../context/AuthContext'
import { CartContext } from '../../context/CartContext'
import { ToastContext } from '../../context/ToastContext'
import { triggerCartFlyEffect } from '../../utilities/cartFlyEffect'
import { formatCategory, formatCurrency } from '../../utilities/format'
import { cn } from '../../utilities/cn'

/**
 * Image with a graceful fallback: products without an `imageUrl` (or whose
 * image fails to load) show a neutral placeholder instead of a broken image.
 * The photo sits shrunk down inside its own bordered frame — rather than
 * filling the tile edge-to-edge — so portrait product shots read cleanly.
 */
export function ProductImage({ product, className, iconClassName = 'h-8 w-8' }) {
  const [failed, setFailed] = useState(false)

  if (!product.imageUrl || failed) {
    return (
      <div
        role="img"
        aria-label={`${product.name} — no image available`}
        className={cn('flex items-center justify-center bg-surface text-muted', className)}
      >
        <BoxIcon className={iconClassName} />
      </div>
    )
  }

  return (
    <div className={cn('flex items-center justify-center bg-surface p-4', className)}>
      <img
        src={product.imageUrl}
        alt={product.name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-full w-full rounded-lg border border-border bg-bg object-contain p-2"
      />
    </div>
  )
}

/** Out-of-stock products stay visible and are flagged, never hidden (FR-025). */
export function StockBadge({ stock }) {
  const inStock = Number(stock) > 0

  return (
    <Badge tone={inStock ? 'success' : 'danger'}>{inStock ? 'In Stock' : 'Out Of Stock'}</Badge>
  )
}

/**
 * Catalogue grid tile: image, name, category, price, availability badge and
 * a link through to the product detail page (User Story 3).
 */
export function ProductCard({ product }) {
  const auth = useContext(AuthContext)
  const cart = useContext(CartContext)
  const toast = useContext(ToastContext)
  const [isIconBouncing, setIsIconBouncing] = useState(false)
  const bounceTimerRef = useRef(null)

  const isCustomer = auth?.user?.role === 'customer' && cart
  const line = isCustomer ? cart.items.find((item) => item.productId === product.id) ?? null : null
  const canAdd = isCustomer && Number(product.stock) > 0
  const pending = isCustomer ? cart.isPending(product.id) : false

  useEffect(
    () => () => {
      if (bounceTimerRef.current) {
        window.clearTimeout(bounceTimerRef.current)
      }
    },
    [],
  )

  async function handleAdd(event) {
    if (!canAdd) return

    const origin = event?.currentTarget
    const result = await cart.addItem(product.id, 1)

    if (!result.ok) {
      toast?.error('Not added', result.error || 'Unable to add this item to your cart.')
      return
    }

    triggerCartFlyEffect(origin)
    toast?.success('Added to cart', `${product.name} is ready in your cart.`)

    setIsIconBouncing(true)
    if (bounceTimerRef.current) {
      window.clearTimeout(bounceTimerRef.current)
    }
    bounceTimerRef.current = window.setTimeout(() => {
      setIsIconBouncing(false)
      bounceTimerRef.current = null
    }, 280)
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-bg shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover focus-within:ring-2 focus-within:ring-primary/30">
      <Link
        to={`/products/${product.id}`}
        tabIndex={-1}
        aria-hidden="true"
        className="block aspect-[3/4] w-full overflow-hidden"
      >
        <ProductImage
          product={product}
          className="h-full w-full transition-transform duration-300 group-hover:scale-105"
        />
      </Link>

      <div className="flex flex-1 flex-col gap-2 p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">
          {formatCategory(product.category)}
        </p>

        <h3 className="text-sm font-semibold text-text">
          <Link
            to={`/products/${product.id}`}
            className="transition-colors hover:text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {product.name}
          </Link>
        </h3>

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <p className="text-lg font-bold text-text">{formatCurrency(product.price)}</p>
          <StockBadge stock={product.stock} />
        </div>

        {isCustomer ? (
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleAdd}
              disabled={!canAdd || pending}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-60"
            >
              <CartIcon className={cn('h-4 w-4', isIconBouncing && 'animate-icon-bounce')} />
              {pending ? 'Adding…' : 'Add'}
            </button>
            <Link
              to={`/products/${product.id}`}
              className="inline-flex h-9 items-center justify-center rounded-lg border border-border bg-bg px-3 text-sm font-medium text-text shadow-sm transition-colors hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              Details
            </Link>
          </div>
        ) : (
          <Link
            to={`/products/${product.id}`}
            className="mt-2 inline-flex h-9 w-full items-center justify-center rounded-lg border border-border bg-bg px-3 text-sm font-medium text-text shadow-sm transition-colors hover:bg-surface focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            View Details
          </Link>
        )}

        {isCustomer && line && (
          <p className="mt-1 text-xs text-muted">
            In cart: <span className="font-medium text-text">{line.quantity}</span>
          </p>
        )}
      </div>
    </article>
  )
}

/** Matches ProductCard's anatomy so the grid does not reflow when data lands. */
export function ProductCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex h-full flex-col overflow-hidden rounded-xl border border-border bg-bg shadow-card"
    >
      <div className="aspect-[3/4] w-full animate-pulse bg-surface" />
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-surface" />
        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <div className="h-5 w-20 animate-pulse rounded bg-surface" />
          <div className="h-5 w-16 animate-pulse rounded-full bg-surface" />
        </div>
        <div className="mt-2 h-9 w-full animate-pulse rounded-lg bg-surface" />
      </div>
    </div>
  )
}
