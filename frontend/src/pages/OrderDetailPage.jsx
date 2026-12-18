import { useEffect, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  MapPin,
  Receipt,
  RotateCcw,
  Smartphone,
  XCircle,
} from 'lucide-react'
import { OrderItemThumb } from '../components/orders/OrderItemThumb'
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge'
import { OrderTimeline } from '../components/orders/OrderTimeline'
import { statusMeta } from '../components/orders/orderStatus'
import { useReorder } from '../hooks/useReorder'
import { useToast } from '../hooks/useToast'
import { cancelOrder, fetchOrder } from '../services/orderApi'
import { parseApiError } from '../utilities/apiError'
import { formatCurrency, formatDateTime } from '../utilities/format'

const PAYMENT_LABELS = {
  card: { label: 'Card', icon: CreditCard },
  upi: { label: 'UPI', icon: Smartphone },
  netbanking: { label: 'Net banking', icon: Landmark },
  cod: { label: 'Cash on delivery', icon: Banknote },
}

function shortId(id) {
  return `#${String(id).slice(-8).toUpperCase()}`
}

function Panel({ title, children, className }) {
  return (
    <section className={`rounded-2xl border border-border bg-bg shadow-sm ${className ?? ''}`}>
      {title && (
        <header className="border-b border-border px-5 py-3.5">
          <h2 className="text-sm font-semibold tracking-tight text-text">{title}</h2>
        </header>
      )}
      {children}
    </section>
  )
}

/**
 * Single order view with live fulfilment tracking (User Story 5). The
 * cancel action is offered only while the API still reports the order as
 * cancellable; the server re-checks that rule regardless (FR-041).
 */
export function OrderDetailPage() {
  const { id } = useParams()
  const location = useLocation()
  const toast = useToast()
  const justPlaced = Boolean(location.state?.justPlaced)

  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [actionError, setActionError] = useState(null)
  const [confirmingCancel, setConfirmingCancel] = useState(false)
  const { reorder, isReordering } = useReorder()

  const queryKey = JSON.stringify([id, reloadCount])

  useEffect(() => {
    let cancelled = false
    const [orderId] = JSON.parse(queryKey)

    async function run() {
      try {
        const data = await fetchOrder(orderId)
        if (!cancelled) setLoaded({ key: queryKey, order: data, error: null })
      } catch (requestError) {
        if (!cancelled) {
          setLoaded({
            key: queryKey,
            order: null,
            error: parseApiError(requestError, 'We could not load this order.').message,
          })
        }
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [queryKey])

  const isLoading = loaded?.key !== queryKey
  const order = loaded?.order ?? null
  const loadError = loaded?.error ?? null

  async function handleCancel() {
    setIsCancelling(true)
    setActionError(null)

    try {
      await cancelOrder(id)
      setConfirmingCancel(false)
      toast.success('Order cancelled', 'Stock has been returned to the merchant.')
      setReloadCount((count) => count + 1)
    } catch (requestError) {
      const { message } = parseApiError(requestError, 'We could not cancel this order.')
      setActionError(message)
      toast.error('Not cancelled', message)
    } finally {
      setIsCancelling(false)
    }
  }

  async function handleReorder() {
    if (!order) return
    await reorder(order)
  }

  if (isLoading) {
    return (
      <div className="min-h-screen w-full bg-canvas">
        <div className="mx-auto w-full max-w-5xl space-y-4 px-4 py-10 sm:px-6 lg:px-8">
          <div className="h-8 w-48 animate-pulse rounded bg-surface" />
          <div className="h-32 animate-pulse rounded-2xl bg-surface" />
          <div className="h-64 animate-pulse rounded-2xl bg-surface" />
        </div>
      </div>
    )
  }

  if (loadError || !order) {
    return (
      <div className="min-h-screen w-full bg-canvas text-text">
        <div className="mx-auto w-full max-w-2xl px-4 py-16 text-center sm:px-6">
          <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger/10 text-danger">
            <AlertCircle className="h-6 w-6" />
          </span>
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Order unavailable</h1>
          <p className="mt-1.5 text-sm text-muted">{loadError}</p>
          <Link
            to="/orders"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-colors hover:bg-primary/90"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to my orders
          </Link>
        </div>
      </div>
    )
  }

  const payment = PAYMENT_LABELS[order.paymentMethod] ?? { label: order.paymentMethod, icon: Receipt }
  const PaymentIcon = payment.icon
  const meta = statusMeta(order.status)

  return (
    <div className="min-h-screen w-full bg-canvas text-text">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <Link
          to="/orders"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
        >
          <ArrowLeft className="h-4 w-4" />
          My orders
        </Link>

        {justPlaced && order.status === 'Placed' && (
          <div className="mt-5 flex items-start gap-3 rounded-2xl border border-primary/25 bg-gradient-to-r from-primary/10 to-accent/10 px-4 py-3.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div>
              <p className="text-sm font-semibold text-text">Thank you — your order is in.</p>
              <p className="text-xs text-muted">
                We have reserved your items and notified the merchant.
                {order.cashbackAmount > 0 &&
                  ` You will earn ${formatCurrency(order.cashbackAmount)} cashback to your wallet once this order is delivered.`}
              </p>
            </div>
          </div>
        )}

        <header className="mb-7 mt-5 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Order {shortId(order.id)}
            </h1>
            <p className="mt-1.5 text-sm text-muted">
              Placed {formatDateTime(order.placedAt)} · {meta.description}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReorder}
              disabled={isReordering}
              className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-border bg-bg px-3.5 text-sm font-semibold text-text transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReordering ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Order again
            </button>
            <OrderStatusBadge status={order.status} className="px-3 py-1.5 text-sm" />
          </div>
        </header>

        {actionError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="font-medium">{actionError}</p>
          </div>
        )}

        <Panel title="Tracking" className="mb-6">
          <div className="px-5 py-6">
            <OrderTimeline
              status={order.status}
              placedAt={order.placedAt}
              cancelledAt={order.cancelledAt}
            />
          </div>
        </Panel>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
          {/* All purchased items live in this one card. */}
          <Panel title={`Items (${order.itemCount})`}>
            <ul className="divide-y divide-border px-5">
              {order.items.map((item) => (
                <li key={item.productId} className="flex items-center gap-3.5 py-4">
                  <OrderItemThumb
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-16 w-16 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/products/${item.productId}`}
                      className="block truncate text-sm font-semibold text-text transition-colors hover:text-primary"
                    >
                      {item.productName}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted">
                      {item.quantity} × {formatCurrency(item.unitPrice)}
                    </p>
                  </div>
                  <p className="shrink-0 text-sm font-semibold tabular-nums text-text">
                    {formatCurrency(item.lineSubtotal)}
                  </p>
                </li>
              ))}
            </ul>

            <div className="space-y-2.5 border-t border-border px-5 py-4">
              <div className="flex items-baseline justify-between text-sm">
                <span className="text-muted">Subtotal</span>
                <span className="font-medium tabular-nums text-text">
                  {formatCurrency(order.subtotal)}
                </span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted">Discount</span>
                  <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    −{formatCurrency(order.discountAmount)}
                  </span>
                </div>
              )}
              {order.walletAmountApplied > 0 && (
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted">Wallet balance applied</span>
                  <span className="font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                    −{formatCurrency(order.walletAmountApplied)}
                  </span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-border pt-3">
                <span className="text-base font-semibold text-text">Total paid</span>
                <span className="text-xl font-bold tabular-nums text-text">
                  {formatCurrency(order.total)}
                </span>
              </div>
              {order.cashbackAmount > 0 && (
                <p className="text-xs text-muted">
                  {order.cashbackCredited ? 'Cashback credited' : 'Cashback on delivery'}:{' '}
                  <span className="font-medium text-primary">
                    {formatCurrency(order.cashbackAmount)}
                  </span>
                </p>
              )}
            </div>
          </Panel>

          <div className="space-y-6">
            <Panel title="Delivery details">
              <div className="space-y-4 px-5 py-4">
                <div className="flex gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <MapPin className="h-[18px] w-[18px]" />
                  </span>
                  <address className="not-italic text-sm leading-relaxed text-muted">
                    <span className="block font-medium text-text">
                      {order.shippingAddress.fullName}
                    </span>
                    {order.shippingAddress.street}
                    <br />
                    {order.shippingAddress.city}, {order.shippingAddress.state}
                    <br />
                    {order.shippingAddress.postalCode}
                  </address>
                </div>

                <div className="flex items-center gap-3 border-t border-border pt-4">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <PaymentIcon className="h-[18px] w-[18px]" />
                  </span>
                  <div>
                    <p className="text-xs text-muted">Payment method</p>
                    <p className="text-sm font-medium text-text">{payment.label}</p>
                  </div>
                </div>
              </div>
            </Panel>

            {order.isCancellable && (
              <Panel>
                <div className="space-y-3 px-5 py-4">
                  <p className="text-sm font-semibold text-text">Changed your mind?</p>
                  <p className="text-xs text-muted">
                    You can cancel until the order ships. Stock goes straight back to the
                    merchant.
                  </p>

                  {confirmingCancel ? (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleCancel}
                        disabled={isCancelling}
                        className="inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-danger px-4 text-sm font-semibold text-white transition-colors hover:bg-danger/90 disabled:opacity-60"
                      >
                        {isCancelling ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <XCircle className="h-4 w-4" />
                        )}
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingCancel(false)}
                        disabled={isCancelling}
                        className="inline-flex h-10 flex-1 items-center justify-center rounded-xl border border-border bg-bg px-4 text-sm font-medium transition-colors hover:bg-surface"
                      >
                        Keep order
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmingCancel(true)}
                      className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-danger/30 bg-danger/5 px-4 text-sm font-semibold text-danger transition-colors hover:bg-danger/10"
                    >
                      <XCircle className="h-4 w-4" />
                      Cancel order
                    </button>
                  )}
                </div>
              </Panel>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
