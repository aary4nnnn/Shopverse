import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Modal } from '../../components/ui/Modal'
import { PageHeader } from '../../components/merchant/PageHeader'
import { StatCard } from '../../components/merchant/StatCard'
import { AlertIcon, CouponsIcon, EditIcon, PlusIcon, TrashIcon, TrendIcon } from '../../components/ui/icons'
import { deleteCoupon, fetchMyCoupons } from '../../services/couponApi'
import { parseApiError } from '../../utilities/apiError'
import { formatCurrency, formatDate, formatNumber } from '../../utilities/format'

const PAGE_SIZE = 10
const EMPTY_RESULT = { data: [], total: 0, page: 1, pageSize: PAGE_SIZE }

function isExpired(coupon) {
  return new Date(coupon.expiresAt).getTime() < Date.now()
}

function statusOf(coupon) {
  if (!coupon.isActive) return { label: 'Deactivated', tone: 'neutral' }
  if (isExpired(coupon)) return { label: 'Expired', tone: 'warning' }
  if (new Date(coupon.startsAt).getTime() > Date.now()) return { label: 'Scheduled', tone: 'neutral' }
  return { label: 'Active', tone: 'primary' }
}

function discountLabel(coupon) {
  return coupon.discountType === 'percentage'
    ? `${coupon.discountValue}% off`
    : `${formatCurrency(coupon.discountValue)} off`
}

function usageLabel(coupon) {
  const limit = coupon.globalUsageLimit === null ? '∞' : formatNumber(coupon.globalUsageLimit)
  return `${formatNumber(coupon.globalUsageCount)} / ${limit}`
}

/** Visibility is independent of validity — a hidden coupon still works by code. */
function visibilityOf(coupon) {
  return coupon.isVisible === false
    ? { label: 'Hidden', tone: 'neutral' }
    : { label: 'Visible', tone: 'success' }
}

/**
 * Merchant coupon management: paginated list of the merchant's own coupons
 * (including deactivated ones) with create/edit/deactivate actions (User
 * Story 8, FR-054).
 */
export function CouponListPage() {
  const navigate = useNavigate()

  const [page, setPage] = useState(1)
  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [pendingCoupon, setPendingCoupon] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const queryKey = JSON.stringify([page, reloadCount])

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const data = await fetchMyCoupons({ page, pageSize: PAGE_SIZE })
        if (!cancelled) setLoaded({ key: queryKey, result: data, error: null })
      } catch (requestError) {
        if (!cancelled) {
          setLoaded({
            key: queryKey,
            result: EMPTY_RESULT,
            error: parseApiError(requestError, 'Unable to load your coupons.').message,
          })
        }
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [queryKey, page])

  const isLoading = loaded?.key !== queryKey
  const result = loaded?.result ?? EMPTY_RESULT
  const error = actionError ?? loaded?.error ?? null

  const stats = useMemo(() => {
    const active = result.data.filter((coupon) => coupon.isActive && !isExpired(coupon))
    return {
      total: result.total,
      active: active.length,
      redemptions: result.data.reduce((sum, coupon) => sum + coupon.globalUsageCount, 0),
    }
  }, [result])

  const totalPages = Math.max(1, Math.ceil(result.total / (result.pageSize || PAGE_SIZE)))
  const reload = () => setReloadCount((count) => count + 1)

  async function handleDeactivate() {
    if (!pendingCoupon) return
    setBusyId(pendingCoupon.id)

    try {
      await deleteCoupon(pendingCoupon.id)
      setPendingCoupon(null)
      setActionError(null)
      reload()
    } catch (requestError) {
      setActionError(parseApiError(requestError, 'Unable to deactivate this coupon.').message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl space-y-6">
      <PageHeader
        title="Coupons"
        description="Create discount codes your customers can apply at checkout."
        actions={
          <Button onClick={() => navigate('/merchant/coupons/new')}>
            <PlusIcon className="h-4 w-4" />
            New coupon
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          label="Total coupons"
          value={formatNumber(stats.total)}
          icon={CouponsIcon}
          tone="primary"
          isLoading={isLoading}
        />
        <StatCard
          label="Currently active"
          value={formatNumber(stats.active)}
          hint="On this page"
          icon={TrendIcon}
          tone="success"
          isLoading={isLoading}
        />
        <StatCard
          label="Total redemptions"
          value={formatNumber(stats.redemptions)}
          hint="On this page"
          icon={AlertIcon}
          tone="neutral"
          isLoading={isLoading}
        />
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-bg shadow-card">
        {error && (
          <div className="flex items-start gap-2 border-b border-border bg-danger/5 px-4 py-3 text-sm text-danger">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <ul className="divide-y divide-border">
            {Array.from({ length: 4 }).map((_, index) => (
              <li key={index} className="flex items-center gap-4 px-4 py-4">
                <div className="h-4 w-24 animate-pulse rounded bg-surface" />
                <div className="h-4 w-16 animate-pulse rounded bg-surface" />
              </li>
            ))}
          </ul>
        ) : result.data.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface text-muted">
              <CouponsIcon className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-text">No coupons yet</h2>
            <p className="mt-1 max-w-sm text-sm text-muted">
              Create a coupon to offer your customers a discount at checkout.
            </p>
            <div className="mt-5">
              <Button onClick={() => navigate('/merchant/coupons/new')}>
                <PlusIcon className="h-4 w-4" />
                New coupon
              </Button>
            </div>
          </div>
        ) : (
          <>
            <table className="hidden w-full text-sm md:table">
              <thead>
                <tr className="border-b border-border bg-surface/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3">Code</th>
                  <th scope="col" className="px-4 py-3">Discount</th>
                  <th scope="col" className="px-4 py-3">Usage</th>
                  <th scope="col" className="px-4 py-3">Window</th>
                  <th scope="col" className="px-4 py-3">Status</th>
                  <th scope="col" className="px-4 py-3">Visibility</th>
                  <th scope="col" className="px-4 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.data.map((coupon) => {
                  const status = statusOf(coupon)
                  const visibility = visibilityOf(coupon)
                  return (
                    <tr key={coupon.id} className="transition-colors hover:bg-surface/50">
                      <td className="px-4 py-3 font-mono font-medium text-text">{coupon.code}</td>
                      <td className="px-4 py-3 text-muted">{discountLabel(coupon)}</td>
                      <td className="px-4 py-3 text-muted">{usageLabel(coupon)}</td>
                      <td className="px-4 py-3 text-muted">
                        {formatDate(coupon.startsAt)} – {formatDate(coupon.expiresAt)}
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={status.tone}>{status.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <Badge tone={visibility.tone}>{visibility.label}</Badge>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => navigate(`/merchant/coupons/${coupon.id}/edit`)}
                            title="Edit coupon"
                            aria-label={`Edit ${coupon.code}`}
                            className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-text"
                          >
                            <EditIcon className="h-[18px] w-[18px]" />
                          </button>
                          {coupon.isActive && (
                            <button
                              type="button"
                              onClick={() => setPendingCoupon(coupon)}
                              disabled={busyId === coupon.id}
                              title="Deactivate coupon"
                              aria-label={`Deactivate ${coupon.code}`}
                              className="rounded-md p-1.5 text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
                            >
                              <TrashIcon className="h-[18px] w-[18px]" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>

            <ul className="divide-y divide-border md:hidden">
              {result.data.map((coupon) => {
                const status = statusOf(coupon)
                const visibility = visibilityOf(coupon)
                return (
                  <li key={coupon.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-mono font-medium text-text">{coupon.code}</span>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <Badge tone={status.tone}>{status.label}</Badge>
                        <Badge tone={visibility.tone}>{visibility.label}</Badge>
                      </div>
                    </div>
                    <p className="text-xs text-muted">
                      {discountLabel(coupon)} · {usageLabel(coupon)} used
                    </p>
                    <p className="text-xs text-muted">
                      {formatDate(coupon.startsAt)} – {formatDate(coupon.expiresAt)}
                    </p>
                    <div className="flex gap-2 pt-1">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => navigate(`/merchant/coupons/${coupon.id}/edit`)}
                      >
                        Edit
                      </Button>
                      {coupon.isActive && (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={busyId === coupon.id}
                          onClick={() => setPendingCoupon(coupon)}
                        >
                          Deactivate
                        </Button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
              <p className="text-xs text-muted">
                Showing <span className="font-medium text-text">{formatNumber(result.data.length)}</span>{' '}
                of <span className="font-medium text-text">{formatNumber(result.total)}</span> coupons
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={result.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                >
                  Previous
                </Button>
                <span className="text-xs text-muted">
                  Page {result.page} of {totalPages}
                </span>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={result.page >= totalPages}
                  onClick={() => setPage((current) => current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          </>
        )}
      </div>

      <Modal
        isOpen={Boolean(pendingCoupon)}
        onClose={() => setPendingCoupon(null)}
        title="Deactivate this coupon?"
      >
        <p className="text-sm text-muted">
          <span className="font-medium text-text">{pendingCoupon?.code}</span> will stop being
          accepted at checkout. Past orders that used it are unaffected.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingCoupon(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleDeactivate} disabled={busyId !== null}>
            {busyId ? 'Deactivating…' : 'Deactivate coupon'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
