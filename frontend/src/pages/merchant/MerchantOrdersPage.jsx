import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, Inbox, Loader2, MapPin, Receipt } from 'lucide-react'
import { PageHeader } from '../../components/merchant/PageHeader'
import { StatCard } from '../../components/merchant/StatCard'
import { OrderItemThumb } from '../../components/orders/OrderItemThumb'
import { OrderStatusBadge } from '../../components/orders/OrderStatusBadge'
import { STATUS_META, TRACKING_STEPS } from '../../components/orders/orderStatus'
import { OrdersIcon, BoxIcon, TrendIcon, AlertIcon } from '../../components/ui/icons'
import { useToast } from '../../hooks/useToast'
import { fetchMerchantOrders, updateOrderStatus } from '../../services/orderApi'
import { parseApiError } from '../../utilities/apiError'
import { formatCurrency, formatDateTime, formatNumber } from '../../utilities/format'
import { cn } from '../../utilities/cn'

const PAGE_SIZE = 10
const EMPTY_RESULT = { data: [], total: 0, page: 1, pageSize: PAGE_SIZE }

const STATUS_FILTERS = [
  { value: 'all', label: 'All' },
  ...TRACKING_STEPS.map((status) => ({ value: status, label: STATUS_META[status].label })),
  { value: 'Cancelled', label: 'Cancelled' },
]

function shortId(id) {
  return `#${String(id).slice(-8).toUpperCase()}`
}

/** Forward-only status control: a merchant can advance an order one step at
 * a time but never move it backward (FR-043). */
function StatusControl({ order, isBusy, onChange }) {
  const next = order.settableStatuses?.[0]

  if (order.status === 'Cancelled') {
    return <p className="text-xs text-muted">Cancelled by the customer — no longer editable.</p>
  }

  if (!next) {
    return <p className="text-xs text-muted">Delivered — this order is complete.</p>
  }

  const options = [order.status, next]

  return (
    <label className="flex items-center gap-2">
      <span className="text-xs font-medium text-muted">Status</span>
      <span className="relative">
        <select
          value={order.status}
          disabled={isBusy}
          onChange={(event) => onChange(event.target.value)}
          aria-label={`Change status of order ${shortId(order.id)}`}
          className="h-9 appearance-none rounded-lg border border-border bg-bg py-0 pl-3 pr-8 text-sm font-medium text-text shadow-sm transition-colors hover:border-primary/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
        >
          {options.map((value) => (
            <option key={value} value={value}>
              {STATUS_META[value]?.label ?? value}
            </option>
          ))}
        </select>
        {isBusy ? (
          <Loader2 className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary" />
        ) : (
          <svg
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
          >
            <path d="m5 7.5 5 5 5-5" />
          </svg>
        )}
      </span>
    </label>
  )
}

function OrderCard({ order, isBusy, onChangeStatus }) {
  return (
    <li className="overflow-hidden rounded-2xl border border-border bg-bg shadow-card transition-shadow hover:shadow-card-hover">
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

      <ul className="divide-y divide-border px-5">
        {order.items.map((item) => (
          <li key={item.productId} className="flex items-center gap-3 py-3.5">
            <OrderItemThumb
              src={item.imageUrl}
              alt={item.productName}
              className="h-12 w-12 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-text">{item.productName}</p>
              <p className="text-xs text-muted">
                {item.quantity} × {formatCurrency(item.unitPrice)}
              </p>
            </div>
            <p className="shrink-0 text-sm font-semibold tabular-nums text-text">
              {formatCurrency(item.lineSubtotal)}
            </p>
          </li>
        ))}
      </ul>

      <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border px-5 py-4">
        <div className="flex items-start gap-2 text-xs text-muted">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          <span>
            {order.shippingAddress?.fullName} · {order.shippingAddress?.city},{' '}
            {order.shippingAddress?.state} {order.shippingAddress?.postalCode}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <div className="text-right">
            <p className="text-xs text-muted">Your revenue</p>
            <p className="text-base font-bold tabular-nums text-text">
              {formatCurrency(order.merchantSubtotal)}
            </p>
          </div>
          <StatusControl order={order} isBusy={isBusy} onChange={onChangeStatus} />
        </div>
      </div>
    </li>
  )
}

/**
 * Orders containing this merchant's products (FR-042). The API already
 * strips other merchants' line items, so nothing here can leak another
 * seller's catalogue or revenue.
 */
export function MerchantOrdersPage() {
  const toast = useToast()

  const [status, setStatus] = useState('all')
  const [page, setPage] = useState(1)
  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const queryKey = JSON.stringify([page, status, reloadCount])

  useEffect(() => {
    let cancelled = false
    const [nextPage, nextStatus] = JSON.parse(queryKey)

    async function run() {
      try {
        const data = await fetchMerchantOrders({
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
            error: parseApiError(requestError, 'Unable to load your orders.').message,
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

  const awaiting = result.data.filter((order) =>
    ['Placed', 'Processing'].includes(order.status),
  ).length
  const revenue = result.data
    .filter((order) => order.status !== 'Cancelled')
    .reduce((sum, order) => sum + order.merchantSubtotal, 0)
  const units = result.data.reduce((sum, order) => sum + order.totalQuantity, 0)

  async function handleStatusChange(order, nextStatus) {
    setBusyId(order.id)

    try {
      await updateOrderStatus(order.id, nextStatus)
      toast.success(
        `${shortId(order.id)} is now ${STATUS_META[nextStatus]?.label ?? nextStatus}`,
        'The customer sees this change immediately.',
      )
      setReloadCount((count) => count + 1)
    } catch (requestError) {
      toast.error(
        'Status not updated',
        parseApiError(requestError, 'Please try again in a moment.').message,
      )
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Orders"
        description="Every order containing one of your products, with fulfilment you control."
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Orders on this page"
          value={formatNumber(result.data.length)}
          hint={`${formatNumber(result.total)} in total`}
          icon={OrdersIcon}
          tone="primary"
          isLoading={isLoading}
        />
        <StatCard
          label="Awaiting fulfilment"
          value={formatNumber(awaiting)}
          hint="Confirmed or processing"
          icon={AlertIcon}
          tone="warning"
          isLoading={isLoading}
        />
        <StatCard
          label="Units sold"
          value={formatNumber(units)}
          icon={BoxIcon}
          tone="neutral"
          isLoading={isLoading}
        />
        <StatCard
          label="Revenue on this page"
          value={formatCurrency(revenue)}
          hint="Your items only"
          icon={TrendIcon}
          tone="success"
          isLoading={isLoading}
        />
      </div>

      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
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
          className="flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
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
              className="h-56 animate-pulse rounded-2xl border border-border bg-surface"
            />
          ))}
        </ul>
      ) : result.data.length === 0 ? (
        <div className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-bg px-6 py-16 text-center shadow-card">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-white shadow-lg shadow-primary/25">
            <Inbox className="h-7 w-7" />
          </span>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold tracking-tight">
              {status === 'all' ? 'No orders yet' : 'Nothing with this status'}
            </h2>
            <p className="mx-auto max-w-sm text-sm text-muted">
              {status === 'all'
                ? 'Orders land here as soon as a customer buys one of your products.'
                : 'Try another status filter to see more of your orders.'}
            </p>
          </div>
          {status === 'all' && (
            <Link
              to="/merchant/products"
              className="inline-flex h-10 items-center rounded-xl border border-border bg-bg px-4 text-sm font-medium shadow-sm transition-colors hover:bg-surface"
            >
              Review your catalogue
            </Link>
          )}
        </div>
      ) : (
        <>
          <ul className="space-y-4">
            {result.data.map((order) => (
              <OrderCard
                key={order.id}
                order={order}
                isBusy={busyId === order.id}
                onChangeStatus={(next) => handleStatusChange(order, next)}
              />
            ))}
          </ul>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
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
  )
}
