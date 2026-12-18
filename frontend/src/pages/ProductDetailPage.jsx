import { useContext, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { Button } from '../components/ui/Button'
import { ArrowLeftIcon, CartIcon, ChevronRightIcon } from '../components/ui/icons'
import { ProductImage, StockBadge } from '../components/catalogue/ProductCard'
import { SimilarProducts } from '../components/catalogue/SimilarProducts'
import { QuantityStepper } from '../components/cart/QuantityStepper'
import { ProductReviews } from '../components/reviews/ProductReviews'
import { AuthContext } from '../context/AuthContext'
import { CartContext } from '../context/CartContext'
import { ToastContext } from '../context/ToastContext'
import { fetchProduct } from '../services/productApi'
import { parseApiError } from '../utilities/apiError'
import { triggerCartFlyEffect } from '../utilities/cartFlyEffect'
import { cn } from '../utilities/cn'
import { formatCategory, formatCurrency } from '../utilities/format'

/**
 * Add-to-cart entry point for signed-in customers (User Story 4). Visitors,
 * merchants, and renders outside the app's providers keep the browse-only
 * view this page had before.
 */
function AddToCart({ product }) {
  const auth = useContext(AuthContext)
  const cart = useContext(CartContext)
  const toast = useContext(ToastContext)
  const [feedback, setFeedback] = useState(null)
  const [isIconBouncing, setIsIconBouncing] = useState(false)
  const bounceTimerRef = useRef(null)

  useEffect(
    () => () => {
      if (bounceTimerRef.current) {
        window.clearTimeout(bounceTimerRef.current)
      }
    },
    [],
  )

  if (!auth || !cart || auth.user?.role !== 'customer') return null

  const line = cart.items.find((item) => item.productId === product.id) ?? null
  const inStock = Number(product.stock) > 0
  const pending = cart.isPending(product.id)
  const maxQuantity = line?.isAvailable ? line.stock : product.stock

  function playAddFeedback(originElement) {
    triggerCartFlyEffect(originElement)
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

  async function run(action, successMessage = null, onSuccess = null) {
    const result = await action()
    if (result.ok && typeof onSuccess === 'function') {
      onSuccess()
    }
    setFeedback(
      result.ok
        ? successMessage && { tone: 'success', message: successMessage }
        : { tone: 'error', message: result.error },
    )
  }

  function handleAdd(event) {
    const origin = event?.currentTarget
    return run(
      () => cart.addItem(product.id, 1),
      'Added to your cart.',
      () => playAddFeedback(origin),
    )
  }

  // The last decrement takes the line out of the cart entirely.
  function handleQuantityChange(next, event) {
    const origin = event?.currentTarget
    return next <= 0
      ? run(() => cart.removeItem(product.id), 'Removed from your cart.')
      : run(
          () => cart.updateItem(product.id, next),
          null,
          () => {
            if (line && next > line.quantity) {
              playAddFeedback(origin)
            }
          },
        )
  }

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      {line ? (
        <div className="flex flex-wrap items-center gap-4">
          <QuantityStepper
            quantity={line.quantity}
            max={maxQuantity}
            label={product.name}
            minQuantity={0}
            disabled={pending}
            onChange={handleQuantityChange}
          />

          <div className="text-sm">
            <p className="font-semibold text-text">
              {formatCurrency(line.lineSubtotal)} <span className="text-muted">in cart</span>
            </p>
            {line.quantity >= maxQuantity && (
              <p className="text-xs text-muted">Maximum available stock reached</p>
            )}
          </div>

          <Link
            to="/cart"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View cart
          </Link>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={handleAdd} disabled={!inStock || pending} className="h-11 px-6">
            <CartIcon className={cn('h-4 w-4', isIconBouncing && 'animate-icon-bounce')} />
            {pending ? 'Adding…' : 'Add to cart'}
          </Button>
          <Link
            to="/cart"
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            View cart
          </Link>
        </div>
      )}

      {feedback && (
        <p
          role="status"
          className={
            feedback.tone === 'success'
              ? 'text-sm font-medium text-accent'
              : 'text-sm font-medium text-danger'
          }
        >
          {feedback.message}
        </p>
      )}
    </div>
  )
}

function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-8 lg:grid-cols-2">
      <div className="aspect-[3/4] w-full animate-pulse rounded-xl bg-surface" />
      <div className="flex flex-col gap-4">
        <div className="h-4 w-24 animate-pulse rounded bg-surface" />
        <div className="h-8 w-3/4 animate-pulse rounded bg-surface" />
        <div className="h-7 w-32 animate-pulse rounded bg-surface" />
        <div className="h-6 w-28 animate-pulse rounded-full bg-surface" />
        <div className="h-24 w-full animate-pulse rounded bg-surface" />
      </div>
    </div>
  )
}

function BackToCatalogue({ variant = 'secondary' }) {
  return (
    <Link to="/catalogue">
      <Button variant={variant}>
        <ArrowLeftIcon className="h-4 w-4" />
        Back to Catalogue
      </Button>
    </Link>
  )
}

/**
 * Public product detail view (User Story 3). Inactive products return a 404
 * from the API and are rendered as "not found"; out-of-stock products stay
 * fully visible with an availability badge and an explanatory message.
 */
export function ProductDetailPage() {
  const { id } = useParams()
  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)

  // `loaded.key` records which request produced the data in state, so the
  // loading status is derived rather than set synchronously inside the effect.
  const requestKey = `${id}#${reloadCount}`

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const product = await fetchProduct(id)
        if (!cancelled) setLoaded({ key: requestKey, status: 'ready', product, error: null })
      } catch (requestError) {
        if (cancelled) return
        const parsed = parseApiError(requestError, 'Unable to load this product.')
        setLoaded({
          key: requestKey,
          status: requestError?.response?.status === 404 ? 'missing' : 'error',
          product: null,
          error: parsed.message,
        })
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [id, requestKey])

  const isLoading = loaded?.key !== requestKey
  const status = isLoading ? 'loading' : loaded.status
  const product = isLoading ? null : loaded.product
  const error = isLoading ? null : loaded.error
  const inStock = Number(product?.stock) > 0

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          <li>
            <Link to="/" className="transition-colors hover:text-primary">
              Home
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRightIcon className="h-4 w-4" />
          </li>
          <li>
            <Link to="/catalogue" className="transition-colors hover:text-primary">
              Catalogue
            </Link>
          </li>
          {product && (
            <>
              <li aria-hidden="true">
                <ChevronRightIcon className="h-4 w-4" />
              </li>
              <li aria-current="page" className="font-medium text-text">
                {product.name}
              </li>
            </>
          )}
        </ol>
      </nav>

      {status === 'loading' && <DetailSkeleton />}

      {status === 'missing' && (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-border bg-surface/50 px-6 py-20 text-center">
          <span className="text-4xl" aria-hidden="true">
            📦
          </span>
          <h1 className="text-xl font-semibold text-text">Product not found</h1>
          <p className="max-w-md text-sm text-muted">
            This product is no longer available, or the link you followed is incorrect.
          </p>
          <BackToCatalogue variant="primary" />
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center gap-4 rounded-xl border border-danger/30 bg-danger/5 px-6 py-20 text-center">
          <h1 className="text-xl font-semibold text-text">Something went wrong</h1>
          <p className="max-w-md text-sm text-danger">{error}</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button onClick={() => setReloadCount((count) => count + 1)}>Retry</Button>
            <BackToCatalogue />
          </div>
        </div>
      )}

      {status === 'ready' && product && (
        <article className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <ProductImage
            product={product}
            iconClassName="h-16 w-16"
            className="aspect-[3/4] w-full rounded-xl border border-border shadow-card"
          />

          <div className="flex flex-col gap-4">
            <p className="text-xs font-medium uppercase tracking-wide text-muted">
              {formatCategory(product.category)}
            </p>

            <h1 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
              {product.name}
            </h1>

            <p className="text-3xl font-bold text-text">{formatCurrency(product.price)}</p>

            <div className="flex flex-wrap items-center gap-3">
              <StockBadge stock={product.stock} />
              {inStock && (
                <span className="text-sm text-muted">{product.stock} available</span>
              )}
            </div>

            {!inStock && (
              <p className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
                This product is currently out of stock. Check back soon — the merchant may
                restock it.
              </p>
            )}

            <section className="border-t border-border pt-4">
              <h2 className="text-sm font-semibold text-text">Description</h2>
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-text/80">
                {product.description}
              </p>
            </section>

            <AddToCart product={product} />

            <div className="pt-2">
              <BackToCatalogue />
            </div>
          </div>

          <div className="lg:col-span-2">
            <ProductReviews productId={product.id} />
          </div>

          <div className="lg:col-span-2">
            <SimilarProducts category={product.category} currentProductId={product.id} />
          </div>
        </article>
      )}
    </div>
  )
}
