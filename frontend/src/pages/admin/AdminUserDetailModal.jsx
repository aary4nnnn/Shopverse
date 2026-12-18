import { useEffect, useState } from 'react'
import { Modal } from '../../components/ui/Modal'
import { fetchAdminUserDetail } from '../../services/adminApi'
import { formatCurrency } from '../../utilities/format'

function Row({ label, value }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm">
      <span className="text-text/60">{label}</span>
      <span className="font-medium text-text">{value}</span>
    </div>
  )
}

/** Fetches and shows a full profile for a single merchant or customer. */
export function AdminUserDetailModal({ userId, onClose }) {
  const [detail, setDetail] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetchAdminUserDetail(userId)
      .then((data) => {
        if (!cancelled) setDetail(data)
      })
      .catch(() => {
        if (!cancelled) setError('Failed to load user details.')
      })
    return () => {
      cancelled = true
    }
  }, [userId])

  return (
    <Modal isOpen onClose={onClose} title={detail ? detail.name : 'User details'}>
      {error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : !detail ? (
        <p className="text-sm text-text/70">Loading…</p>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-border p-3">
            <Row label="Email" value={detail.email} />
            <Row label="Role" value={<span className="capitalize">{detail.role}</span>} />
            <Row
              label="Status"
              value={
                <span className={detail.status === 'banned' ? 'text-danger' : 'text-success'}>
                  {detail.status === 'banned' ? 'Banned' : 'Active'}
                </span>
              }
            />
            {detail.status === 'banned' && detail.banReason && (
              <Row label="Ban reason" value={detail.banReason} />
            )}
          </div>

          {detail.role === 'merchant' ? (
            <div>
              <h3 className="mb-2 text-sm font-semibold text-text">
                Products ({detail.products?.length ?? 0})
              </h3>
              <div className="max-h-64 space-y-2 overflow-y-auto">
                {detail.products?.length ? (
                  detail.products.map((product) => (
                    <div
                      key={product.id}
                      className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-text">{product.name}</p>
                        <p className="text-xs text-text/60">
                          {product.category} · stock {product.stock}
                          {!product.isActive && ' · inactive'}
                        </p>
                      </div>
                      <span className="shrink-0 font-semibold text-text">
                        {formatCurrency(product.price)}
                      </span>
                    </div>
                  ))
                ) : (
                  <p className="text-sm text-text/60">No products.</p>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs uppercase tracking-wide text-text/60">Orders</p>
                  <p className="mt-1 text-xl font-semibold text-text">{detail.orderCount ?? 0}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs uppercase tracking-wide text-text/60">Total spent</p>
                  <p className="mt-1 text-xl font-semibold text-text">
                    {formatCurrency(detail.totalSpent ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs uppercase tracking-wide text-text/60">Wallet</p>
                  <p className="mt-1 text-xl font-semibold text-text">
                    {formatCurrency(detail.walletBalance ?? 0)}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs uppercase tracking-wide text-text/60">Reviews</p>
                  <p className="mt-1 text-xl font-semibold text-text">{detail.reviewCount ?? 0}</p>
                </div>
              </div>

              <div>
                <h3 className="mb-2 text-sm font-semibold text-text">Recent orders</h3>
                <div className="max-h-56 space-y-2 overflow-y-auto">
                  {detail.orders?.length ? (
                    detail.orders.map((order) => (
                      <div
                        key={order.id}
                        className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2 text-sm"
                      >
                        <div>
                          <p className="font-medium text-text">#{order.id.slice(-6)}</p>
                          <p className="text-xs text-text/60">
                            {order.status} · {order.itemCount} items
                          </p>
                        </div>
                        <span className="font-semibold text-text">
                          {formatCurrency(order.total)}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-text/60">No orders.</p>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </Modal>
  )
}
