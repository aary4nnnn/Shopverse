import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Package, Receipt, RotateCcw } from 'lucide-react'
import { OrderItemThumb } from '../orders/OrderItemThumb'
import { Badge } from '../ui/Badge'
import { Button } from '../ui/Button'
import { useCart } from '../../hooks/useCart'
import { fetchMyOrders } from '../../services/orderApi'
import { parseApiError } from '../../utilities/apiError'
import { formatCurrency, formatDate } from '../../utilities/format'

const PAGE_SIZE = 5

function shortId(id) {
  return `#${String(id).slice(-8).toUpperCase()}`
}

/** Derived from the order's fulfilment status: cancelled orders are refunded, everything else is paid. */
function paymentStatus(order) {
  return order.status === 'Cancelled' ? 'Refunded' : 'Paid'
}

function paymentTone(order) {
  return order.status === 'Cancelled' ? 'warning' : 'success'
}

function deliveryTone(status) {
  if (status === 'Delivered') return 'success'
  if (status === 'Cancelled') return 'danger'
  if (status === 'Shipped' || status === 'Processing') return 'primary'
  return 'neutral'
}

/** Order history summary for the profile page: products, dates, totals, payment/delivery status, and reorder. */
export function OrderHistoryTab() {
  const [loaded, setLoaded] = useState(null)
  const [reorderingId, setReorderingId] = useState(null)
  const [reorderNotice, setReorderNotice] = useState(null)
  const { addItem } = useCart()

  async function handleReorder(order) {
    setReorderingId(order.id)
    setReorderNotice(null)

    const failed = []
    for (const item of order.items) {
      const result = await addItem(item.productId, item.quantity)
      if (!result.ok) failed.push(item.productName)
    }

    const added = order.items.length - failed.length
    setReorderNotice({
      orderId: order.id,
      tone: failed.length ? 'warning' : 'success',
      message: failed.length
        ? `Added ${added} of ${order.items.length} items. Could not add: ${failed.join(', ')}.`
        : 'All items were added to your cart.',
    })
    setReorderingId(null)
  }

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const data = await fetchMyOrders({ page: 1, pageSize: PAGE_SIZE })
        if (!cancelled) setLoaded({ result: data, error: null })
      } catch (requestError) {
        if (!cancelled) {
          setLoaded({
            result: { data: [], total: 0 },
            error: parseApiError(requestError, 'We could not load your orders.').message,
          })
        }
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [])

  if (!loaded) {
    return <p className="py-6 text-sm text-muted">Loading your orders…</p>
  }

  if (loaded.error) {
    return <p className="py-6 text-sm text-danger">{loaded.error}</p>
  }

  const orders = loaded.result.data

  if (!orders.length) {
    return (
      <div className="flex flex-col items-center gap-2 py-10 text-center">
        <Package className="h-8 w-8 text-muted" />
        <p className="text-sm text-muted">You have not placed any orders yet.</p>
        <Link to="/catalogue" className="text-sm font-semibold text-primary hover:text-primary/80">
          Start shopping
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {orders.map((order) => (
          <li
            key={order.id}
            className="overflow-hidden rounded-xl border border-border bg-canvas/40"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
                  <Receipt className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-text">{shortId(order.id)}</p>
                  <p className="text-xs text-muted">{formatDate(order.placedAt)}</p>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Badge tone={paymentTone(order)}>{paymentStatus(order)}</Badge>
                <Badge tone={deliveryTone(order.status)}>{order.status}</Badge>
              </div>
            </div>

            <div className="space-y-3 px-4 py-3.5">
              <div className="flex items-center gap-2">
                {order.items.slice(0, 4).map((item) => (
                  <OrderItemThumb
                    key={item.productId}
                    src={item.imageUrl}
                    alt={item.productName}
                    className="h-10 w-10"
                  />
                ))}
                {order.items.length > 4 && (
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-dashed border-border text-xs font-semibold text-muted">
                    +{order.items.length - 4}
                  </span>
                )}
              </div>

              <p className="truncate text-xs text-muted">
                {order.items.map((item) => item.productName).join(', ')}
              </p>

              <div className="flex items-center justify-between gap-3">
                <p className="text-base font-bold tabular-nums text-text">
                  {formatCurrency(order.total)}
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleReorder(order)}
                    disabled={reorderingId !== null}
                  >
                    <RotateCcw className="h-4 w-4" />
                    {reorderingId === order.id ? 'Adding…' : 'Reorder'}
                  </Button>
                  <Link
                    to={`/orders/${order.id}`}
                    className="inline-flex items-center gap-1 text-sm font-semibold text-primary transition-colors hover:text-primary/80"
                  >
                    View details
                    <ChevronRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
              {reorderNotice?.orderId === order.id && (
                <p
                  role="status"
                  className={
                    reorderNotice.tone === 'warning' ? 'text-xs text-danger' : 'text-xs text-primary'
                  }
                >
                  {reorderNotice.message}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>

      {loaded.result.total > orders.length && (
        <Link
          to="/orders"
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:text-primary/80"
        >
          View all orders
          <ChevronRight className="h-4 w-4" />
        </Link>
      )}
    </div>
  )
}
