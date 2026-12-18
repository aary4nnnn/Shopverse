import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertCircle,
  ChevronRight,
  Loader2,
  Package,
  Receipt,
  RotateCcw,
  ShoppingBag,
} from 'lucide-react'
import { OrderItemThumb } from '../components/orders/OrderItemThumb'
import { OrderStatusBadge } from '../components/orders/OrderStatusBadge'
import { TRACKING_STEPS, trackingIndex } from '../components/orders/orderStatus'
import { fetchMyOrders } from '../services/orderApi'
import { useReorder } from '../hooks/useReorder'
import { parseApiError } from '../utilities/apiError'
import { formatCurrency, formatDateTime } from '../utilities/format'
import { cn } from '../utilities/cn'

const PAGE_SIZE = 8
const EMPTY_RESULT = { data: [], total: 0, page: 1, pageSize: PAGE_SIZE }

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'Placed', label: 'Confirmed' },
  { value: 'Processing', label: 'Processing' },
  { value: 'Shipped', label: 'Shipped' },
  { value: 'Delivered', label: 'Delivered' },
  { value: 'Cancelled', label: 'Cancelled' },
]

function shortId(id) {
  return `#${String(id).slice(-8).toUpperCase()}`
}

/** Four-segment progress rail mirroring the detail page's tracker. */
function MiniProgress({ status }) {
  if (status === 'Cancelled') {
    return (
      <div className="h-1.5 w-full rounded-full bg-rose-500/20">
        <div className="h-full w-full rounded-full bg-rose-500/40" />
      </div>
    )
  }

  const current = Math.max(0, trackingIndex(status))

  return (
    <div className="flex gap-1.5" aria-hidden="true">
      {TRACKING_STEPS.map((step, index) => (
        <span
          key={step}
          className={cn(
            'h-1.5 flex-1 rounded-full',
            index <= current ? 'bg-gradient-to-r from-primary to-accent' : 'bg-border',
          )}
        />
      ))}
    </div>
  )
}

function OrderCard({ order, isReordering, onReorder }) {
  const visible = order.items.slice(0, 4)
  const overflow = order.items.length - visible.length

  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-bg shadow-sm transition-shadow hover:shadow-md">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface/60 px-5 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Receipt className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight text-text">{shortId(order.id)}</p>
            <p className="text-xs text-muted">{formatDateTime(order.placedAt)}</p>
          </div>
        </div>
        <OrderStatusBadge status={order.status} />
      </div>

      <div className="space-y-4 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2">
            {visible.map((item) => (
              <OrderItemThumb
                key={item.productId}
                src={item.imageUrl}
                alt={item.productName}
                className="h-12 w-12"
              />
            ))}
            {overflow > 0 && (
              <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-dashed border-border text-xs font-semibold text-muted">
                +{overflow}
              </span>
            )}
          </div>

          <div className="text-right">
            <p className="text-xs text-muted">
              {order.totalQuantity} {order.totalQuantity === 1 ? 'item' : 'items'}
            </p>
            <p className="text-lg font-bold tabular-nums text-text">
              {formatCurrency(order.total)}
            </p>
          </div>
        </div>

        <MiniProgress status={order.status} />

        <div className="flex items-center justify-between gap-3">
          <p className="truncate text-xs text-muted">
            {order.items.map((item) => item.productName).join(', ')}
          </p>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => onReorder(order)}
              disabled={isReordering}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-border bg-bg px-2.5 text-xs font-semibold text-text transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isReordering ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <RotateCcw className="h-3.5 w-3.5" />
              )}
              Order again
            </button>
            <Link
              to={`/orders/${order.id}`}
              className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
            >
              Track order
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </li>
  )
}

/** Paginated history of the signed-in customer's own orders (FR-040). */
export function OrderHistoryPage() {
  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [loaded, setLoaded] = useState(null)
  const [reorderingOrderId, setReorderingOrderId] = useState(null)
  const { reorder, isReordering } = useReorder()

  const queryKey = JSON.stringify([page, status])

  useEffect(() => {
    let cancelled = false
    const [nextPage, nextStatus] = JSON.parse(queryKey)

    async function run() {
      try {
        const data = await fetchMyOrders({
          page: nextPage,
          pageSize: PAGE_SIZE,
          status: nextStatus === 'all' ? undefined : nextStatus,
        })
        if (!cancelled) setLoaded({ key: queryKey, result: data, error: null })
      } catch (requestError) {
        if (!cancelled) {
          setLoaded({
            key: queryKey,
            result: EMPTY_RESULT,
            error: parseApiError(requestError, 'We could not load your orders.').message,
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
  const result = loaded?.result ?? EMPTY_RESULT
  const error = loaded?.error ?? null
  const totalPages = Math.max(1, Math.ceil(result.total / (result.pageSize || PAGE_SIZE)))

  async function handleReorder(order) {
    if (isReordering) return
    setReorderingOrderId(order.id)
    await reorder(order)
    setReorderingOrderId(null)
  }

  return (
    <div className="min-h-screen w-full bg-canvas text-text">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">My orders</h1>
            <p className="mt-1.5 text-sm text-muted">
              Track every order you have placed and follow it to your door.
            </p>
          </div>
          <Link
            to="/catalogue"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-border bg-bg px-4 text-sm font-medium shadow-sm transition-colors hover:bg-surface"
          >
            <ShoppingBag className="h-4 w-4" />
            Continue shopping
          </Link>
        </header>

        <div className="mb-6 -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {STATUS_FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => {
                setPage(1)
                setStatus(filter.value)
              }}
              className={cn(
                'shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors',
                status === filter.value
                  ? 'border-primary bg-primary text-white shadow-sm shadow-primary/25'
                  : 'border-border bg-bg text-muted hover:border-primary/40 hover:text-text',
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="font-medium">{error}</p>
          </div>
        )}

        {isLoading ? (
          <ul className="space-y-4" aria-hidden="true">
            {[0, 1, 2].map((row) => (
              <li
                key={row}
                className="h-44 animate-pulse rounded-2xl border border-border bg-surface"
              />
            ))}
          </ul>
        ) : result.data.length === 0 ? (
          <div className="flex flex-col items-center gap-5 rounded-2xl border border-border bg-bg px-6 py-16 text-center shadow-sm">
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-white shadow-lg shadow-primary/25">
              <Package className="h-7 w-7" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-lg font-semibold tracking-tight">
                {status === 'all' ? 'No orders yet' : 'Nothing with this status'}
              </h2>
              <p className="mx-auto max-w-sm text-sm text-muted">
                {status === 'all'
                  ? 'Once you place an order it will appear here with live tracking.'
                  : 'Try a different status filter to see more of your orders.'}
              </p>
            </div>
            <Link
              to="/catalogue"
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold text-white shadow-lg shadow-primary/25 transition-colors hover:bg-primary/90"
            >
              Start shopping
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <>
            <ul className="space-y-4">
              {result.data.map((order) => (
                <OrderCard
                  key={order.id}
                  order={order}
                  isReordering={isReordering && reorderingOrderId === order.id}
                  onReorder={handleReorder}
                />
              ))}
            </ul>

            {totalPages > 1 && (
              <div className="mt-6 flex items-center justify-between gap-3">
                <p className="text-xs text-muted">
                  Page {result.page} of {totalPages}
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={result.page <= 1}
                    onClick={() => setPage((current) => Math.max(1, current - 1))}
                    className="h-9 rounded-lg border border-border bg-bg px-3.5 text-sm font-medium transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={result.page >= totalPages}
                    onClick={() => setPage((current) => current + 1)}
                    className="h-9 rounded-lg border border-border bg-bg px-3.5 text-sm font-medium transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
