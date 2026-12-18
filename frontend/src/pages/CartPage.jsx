import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  ShieldCheck,
  ShoppingCart,
  Trash2,
  Truck,
} from 'lucide-react'
import { ProductImage } from '../components/catalogue/ProductCard'
import { QuantityStepper, Spinner } from '../components/cart/QuantityStepper'
import { useCart } from '../hooks/useCart'
import { useToast } from '../hooks/useToast'
import { triggerCartFlyEffect } from '../utilities/cartFlyEffect'
import { formatCategory, formatCurrency } from '../utilities/format'
import { cn } from '../utilities/cn'

const PANEL = 'rounded-2xl border border-border bg-bg shadow-card'
const CTA =
  'inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold tracking-wide text-white shadow-lg shadow-primary/25 transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-border disabled:text-muted disabled:shadow-none'

function CartSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
      <div className={cn(PANEL, 'divide-y divide-border')}>
        {[0, 1, 2].map((row) => (
          <div key={row} className="flex gap-4 p-4 sm:p-5">
            <div className="h-24 w-24 animate-pulse rounded-xl bg-surface sm:h-28 sm:w-28" />
            <div className="flex flex-1 flex-col gap-3 py-1">
              <div className="h-3 w-24 animate-pulse rounded bg-surface" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-surface" />
              <div className="mt-auto flex items-center justify-between">
                <div className="h-10 w-32 animate-pulse rounded-full bg-surface" />
                <div className="h-5 w-20 animate-pulse rounded bg-surface" />
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className={cn(PANEL, 'h-72 animate-pulse bg-surface')} />
    </div>
  )
}

function EmptyCart() {
  return (
    <div className={cn(PANEL, 'flex flex-col items-center gap-5 px-6 py-16 text-center sm:py-24')}>
      <span className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-white shadow-lg shadow-primary/25">
        <ShoppingCart className="h-9 w-9" />
      </span>

      <div className="space-y-2">
        <h2 className="text-xl font-bold tracking-tight sm:text-2xl">Your cart is empty</h2>
        <p className="mx-auto max-w-sm text-sm leading-relaxed text-muted">
          Browse the catalogue and add the pieces you love — we&apos;ll keep them here for your
          next visit.
        </p>
      </div>

      <Link to="/catalogue" className={cn(CTA, 'max-w-xs')}>
        Start shopping
        <ChevronRight className="h-4 w-4" />
      </Link>
    </div>
  )
}

/** Stock-bounded messaging: never offers a quantity the merchant cannot fulfil (FR-030). */
function LineNotice({ item }) {
  const warning =
    'flex items-start gap-2 rounded-lg border border-warning/30 bg-warning/10 px-3 py-2 text-xs font-medium text-warning'

  if (!item.isAvailable) {
    return (
      <p className={warning}>
        <AlertCircle className="mt-px h-4 w-4 shrink-0" />
        This product is no longer available. Remove it to continue.
      </p>
    )
  }

  if (item.exceedsStock) {
    return (
      <p className={warning}>
        <AlertCircle className="mt-px h-4 w-4 shrink-0" />
        Only {item.stock} left in stock — lower the quantity to continue.
      </p>
    )
  }

  if (item.stock <= 5) {
    return <p className="text-xs font-medium text-warning">Only {item.stock} left in stock</p>
  }

  return <p className="text-xs text-muted">{item.stock} in stock</p>
}

function CartLineItem({ item, isPending, onUpdate, onRemove, index }) {
  return (
    <li
      style={{ animationDelay: `${Math.min(index * 120, 600)}ms` }}
      className={cn(
        'animate-cart-line-in relative flex gap-4 p-4 transition-all duration-700 ease-out hover:bg-surface/50 sm:gap-5 sm:p-5 motion-reduce:animate-none',
        isPending && 'opacity-75',
      )}
    >
      <Link
        to={`/products/${item.productId}`}
        className="shrink-0 overflow-hidden rounded-xl border border-border"
        tabIndex={-1}
        aria-hidden="true"
      >
        <ProductImage
          product={item}
          iconClassName="h-7 w-7"
          className="h-24 w-24 transition-transform duration-300 hover:scale-105 sm:h-28 sm:w-28"
        />
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            {item.category && (
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                {formatCategory(item.category)}
              </p>
            )}
            <h3 className="truncate text-base font-semibold">
              <Link
                to={`/products/${item.productId}`}
                className="text-text transition-colors hover:text-primary"
              >
                {item.name}
              </Link>
            </h3>
            <p className="text-sm text-muted">{formatCurrency(item.price)} each</p>
          </div>

          <button
            type="button"
            aria-label={`Remove ${item.name} from cart`}
            disabled={isPending}
            onClick={onRemove}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <LineNotice item={item} />

        <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-1">
          <QuantityStepper
            quantity={item.quantity}
            max={item.isAvailable ? item.stock : 0}
            label={item.name}
            disabled={isPending}
            onChange={(nextQuantity, event) => onUpdate(nextQuantity, event, item.quantity)}
          />
          <p className="text-lg font-bold tabular-nums text-text">
            {formatCurrency(item.lineSubtotal)}
          </p>
        </div>
      </div>
    </li>
  )
}

function SummaryRow({ label, value, emphasis = false }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <span className={emphasis ? 'text-base font-semibold text-text' : 'text-sm text-muted'}>
        {label}
      </span>
      <span
        className={cn(
          'tabular-nums text-text',
          emphasis ? 'text-2xl font-bold' : 'text-sm font-medium',
        )}
      >
        {value}
      </span>
    </div>
  )
}

function OrderSummary({ cart, isBusy, onClear, animateTotal }) {
  const blocked = cart.hasUnavailableItems || cart.items.length === 0

  return (
    <aside className="lg:sticky lg:top-24">
      <section className={cn(PANEL, 'animate-cart-summary-in overflow-hidden motion-reduce:animate-none')}>
        <header className="bg-gradient-to-r from-primary to-accent px-6 py-4">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-white">
            Order summary
          </h2>
        </header>

        <div className="space-y-5 px-6 py-6">
          <div className="space-y-3">
            <SummaryRow
              label={`Subtotal (${cart.totalQuantity} ${cart.totalQuantity === 1 ? 'item' : 'items'})`}
              value={formatCurrency(cart.total)}
            />
            <SummaryRow label="Shipping" value="Calculated at checkout" />
          </div>

          <div className={cn('border-t border-border pt-5', animateTotal && 'animate-cart-total-glow')}>
            <SummaryRow label="Total" value={formatCurrency(cart.total)} emphasis />
            <p className="mt-1 text-xs text-muted">Taxes and shipping calculated at checkout.</p>
          </div>

          {cart.hasUnavailableItems && (
            <p className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-xs font-medium text-warning">
              <AlertCircle className="mt-px h-4 w-4 shrink-0" />
              Resolve the highlighted items above before you can continue.
            </p>
          )}

          <Link
            to="/checkout"
            aria-disabled={blocked || isBusy}
            onClick={(event) => {
              if (blocked || isBusy) event.preventDefault()
            }}
            className={cn(CTA, (blocked || isBusy) && 'pointer-events-none opacity-60')}
          >
            {isBusy ? <Spinner /> : null}
            Proceed to checkout
            <ChevronRight className="h-4 w-4" />
          </Link>

          <Link
            to="/catalogue"
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-bg text-sm font-medium text-text transition-colors hover:bg-surface"
          >
            <ArrowLeft className="h-4 w-4" />
            Continue shopping
          </Link>

          {cart.items.length > 0 && (
            <button
              type="button"
              onClick={onClear}
              disabled={isBusy}
              className="w-full text-center text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-danger hover:underline disabled:cursor-not-allowed disabled:opacity-50"
            >
              Clear cart
            </button>
          )}

          <ul className="grid gap-2.5 border-t border-border pt-5">
            <li className="flex items-center gap-2.5 text-xs text-muted">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Secure, role-protected checkout
            </li>
            <li className="flex items-center gap-2.5 text-xs text-muted">
              <Truck className="h-4 w-4 text-primary" />
              Stock reserved only once your order is placed
            </li>
          </ul>
        </div>
      </section>
    </aside>
  )
}

/**
 * Customer shopping cart (User Story 4). Quantities, line subtotals and the
 * running total are always whatever the API returns, so the view can never
 * drift from the server-held cart or from current stock. Repeat adds of one
 * product are merged server-side into a single line with a combined quantity.
 */
export function CartPage() {
  const {
    cart,
    isLoading,
    isBusy,
    isPending,
    error,
    clearError,
    refresh,
    updateItem,
    removeItem,
    clear,
  } = useCart()
  const toast = useToast()
  const [animateTotal, setAnimateTotal] = useState(false)
  const previousTotalRef = useRef(cart.total)

  const isEmpty = !isLoading && cart.items.length === 0

  useEffect(() => {
    if (isLoading) {
      previousTotalRef.current = cart.total
      return
    }

    if (previousTotalRef.current !== cart.total) {
      setAnimateTotal(true)
      const timeoutId = window.setTimeout(() => setAnimateTotal(false), 900)
      previousTotalRef.current = cart.total
      return () => window.clearTimeout(timeoutId)
    }

    previousTotalRef.current = cart.total
  }, [cart.total, isLoading])

  async function handleRemove(item) {
    const result = await removeItem(item.productId)
    if (result.ok) {
      toast.info(`${item.name} removed`, 'You can add it again from the catalogue.')
    }
  }

  async function handleClear() {
    const result = await clear()
    if (result.ok) toast.info('Cart cleared')
  }

  return (
    <div className="mx-auto w-full max-w-7xl animate-cart-page-in px-4 py-8 motion-reduce:animate-none sm:px-6 sm:py-10 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6">
        <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
          <li>
            <Link to="/" className="transition-colors hover:text-primary">
              Home
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-4 w-4" />
          </li>
          <li>
            <Link to="/catalogue" className="transition-colors hover:text-primary">
              Catalogue
            </Link>
          </li>
          <li aria-hidden="true">
            <ChevronRight className="h-4 w-4" />
          </li>
          <li aria-current="page" className="font-medium text-text">
            Cart
          </li>
        </ol>
      </nav>

      <header className="mb-8">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Shopping cart</h1>
        <p className="mt-1.5 text-sm text-muted">
          {isLoading
            ? 'Loading your cart…'
            : cart.items.length === 0
              ? 'Nothing here yet.'
              : `${cart.totalQuantity} ${cart.totalQuantity === 1 ? 'item' : 'items'} ready for checkout.`}
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <p className="flex-1 font-medium">{error}</p>
          <div className="flex shrink-0 items-center gap-3">
            <button
              type="button"
              onClick={refresh}
              className="text-xs font-semibold underline underline-offset-4"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={clearError}
              aria-label="Dismiss error"
              className="text-xs font-semibold underline underline-offset-4"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {isLoading && <CartSkeleton />}

      {!isLoading && isEmpty && <EmptyCart />}

      {!isLoading && !isEmpty && (
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          {/* Every line sits inside this single card, separated by dividers. */}
          <ul className={cn(PANEL, 'divide-y divide-border overflow-hidden')}>
            {cart.items.map((item, index) => (
              <CartLineItem
                key={item.productId}
                item={item}
                index={index}
                isPending={isPending(item.productId)}
                onUpdate={async (quantity, event, currentQuantity) => {
                  const result = await updateItem(item.productId, quantity)
                  if (result.ok && quantity > currentQuantity) {
                    triggerCartFlyEffect(event?.currentTarget)
                  }
                }}
                onRemove={() => handleRemove(item)}
              />
            ))}
          </ul>

          <OrderSummary cart={cart} isBusy={isBusy} onClear={handleClear} animateTotal={animateTotal} />
        </div>
      )}
    </div>
  )
}
