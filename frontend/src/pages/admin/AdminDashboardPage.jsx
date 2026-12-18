import { useEffect, useMemo, useState } from 'react'
import { Card } from '../../components/ui/Card'
import { Button } from '../../components/ui/Button'
import { useAuth } from '../../hooks/useAuth'
import { useToast } from '../../hooks/useToast'
import { formatCurrency } from '../../utilities/format'
import {
  banAdminUser,
  fetchAdminProducts,
  fetchAdminUsers,
  removeAdminMerchant,
  unbanAdminUser,
} from '../../services/adminApi'
import { AdminUserDetailModal } from './AdminUserDetailModal'

const FILTERS = [
  { value: 'merchant', label: 'Merchants' },
  { value: 'customer', label: 'Customers' },
  { value: '', label: 'All' },
]

function StatusBadge({ status }) {
  const banned = status === 'banned'
  return (
    <span
      className={
        'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ' +
        (banned ? 'bg-danger/15 text-danger' : 'bg-success/15 text-success')
      }
    >
      {banned ? 'Banned' : 'Active'}
    </span>
  )
}

export function AdminDashboardPage() {
  const { user } = useAuth()
  const toast = useToast()
  const [tab, setTab] = useState('accounts')
  const [filter, setFilter] = useState('merchant')
  const [reloadCount, setReloadCount] = useState(0)
  const [loaded, setLoaded] = useState(null)
  const [busyId, setBusyId] = useState(null)
  const [detailUserId, setDetailUserId] = useState(null)

  // Products tab state.
  const [productSearch, setProductSearch] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [productsLoaded, setProductsLoaded] = useState(null)

  const queryKey = JSON.stringify([filter, reloadCount])
  const productKey = JSON.stringify([productQuery, reloadCount])

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const data = await fetchAdminUsers(filter || undefined)
        if (!cancelled) setLoaded({ key: queryKey, users: data })
      } catch {
        if (!cancelled) {
          setLoaded({ key: queryKey, users: [] })
          toast.error('Failed to load users')
        }
      }
    }

    run()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queryKey])

  useEffect(() => {
    if (tab !== 'products') return undefined
    let cancelled = false
    fetchAdminProducts(productQuery ? { search: productQuery } : {})
      .then((data) => {
        if (!cancelled) setProductsLoaded({ key: productKey, products: data })
      })
      .catch(() => {
        if (!cancelled) {
          setProductsLoaded({ key: productKey, products: [] })
          toast.error('Failed to load products')
        }
      })
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, productKey])

  const isLoading = loaded?.key !== queryKey
  const users = useMemo(() => loaded?.users ?? [], [loaded])
  const productsIsLoading = productsLoaded?.key !== productKey
  const products = useMemo(() => productsLoaded?.products ?? [], [productsLoaded])
  const reload = () => setReloadCount((count) => count + 1)

  const stats = useMemo(() => {
    const merchants = users.filter((u) => u.role === 'merchant')
    return {
      total: users.length,
      banned: users.filter((u) => u.status === 'banned').length,
      merchants: merchants.length,
    }
  }, [users])

  async function handleBan(user) {
    const reason = window.prompt(`Reason for banning ${user.name}?`, 'Policy violation')
    if (reason === null) return
    setBusyId(user.id)
    try {
      await banAdminUser(user.id, reason)
      toast.success(`${user.name} banned`)
      reload()
    } catch {
      toast.error('Could not ban user')
    } finally {
      setBusyId(null)
    }
  }

  async function handleUnban(user) {
    setBusyId(user.id)
    try {
      await unbanAdminUser(user.id)
      toast.success(`${user.name} reinstated`)
      reload()
    } catch {
      toast.error('Could not unban user')
    } finally {
      setBusyId(null)
    }
  }

  async function handleRemove(user) {
    if (
      !window.confirm(
        `Permanently remove merchant ${user.name}? Their products will be delisted. This cannot be undone.`,
      )
    ) {
      return
    }
    setBusyId(user.id)
    try {
      await removeAdminMerchant(user.id)
      toast.success(`${user.name} removed`)
      reload()
    } catch {
      toast.error('Could not remove merchant')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
      <header className="mb-6 overflow-hidden rounded-2xl border border-primary/30 bg-gradient-to-r from-primary/15 via-primary/10 to-transparent p-5 shadow-sm ring-1 ring-primary/20 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1 text-xs font-bold uppercase tracking-wider text-white shadow-sm">
              <span aria-hidden="true">★</span>
              Admin Panel
            </span>
            <h1 className="mt-3 text-2xl font-semibold text-text sm:text-3xl">
              Admin Console
            </h1>
            <p className="mt-1 text-sm text-text/70">
              Welcome, {user?.name || 'Administrator'} — you have full control over the platform.
            </p>
          </div>
          <span className="inline-flex items-center gap-2 rounded-lg border border-primary/30 bg-bg/60 px-3 py-1.5 text-xs font-medium text-primary">
            <span className="h-2 w-2 animate-pulse rounded-full bg-primary" aria-hidden="true" />
            Elevated access
          </span>
        </div>
      </header>

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-text/60">Accounts</p>
          <p className="mt-1 text-2xl font-semibold text-text">{stats.total}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-text/60">Merchants</p>
          <p className="mt-1 text-2xl font-semibold text-text">{stats.merchants}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs uppercase tracking-wide text-text/60">Banned</p>
          <p className="mt-1 text-2xl font-semibold text-danger">{stats.banned}</p>
        </Card>
      </div>

      <div className="mb-4 flex gap-2 border-b border-border">
        {[
          { value: 'accounts', label: 'Accounts' },
          { value: 'products', label: 'All Products' },
        ].map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setTab(t.value)}
            className={
              'relative -mb-px border-b-2 px-4 py-2 text-sm font-medium transition-colors ' +
              (tab === t.value
                ? 'border-primary text-primary'
                : 'border-transparent text-text/60 hover:text-text')
            }
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'accounts' ? (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            {FILTERS.map((f) => (
              <Button
                key={f.label}
                size="sm"
                variant={filter === f.value ? 'primary' : 'secondary'}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </Button>
            ))}
            <Button size="sm" variant="ghost" onClick={reload}>
              Refresh
            </Button>
          </div>

          <Card className="overflow-hidden p-0">
            {isLoading ? (
              <p className="p-6 text-sm text-text/70">Loading…</p>
            ) : users.length === 0 ? (
              <p className="p-6 text-sm text-text/70">No accounts found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-surface/50 text-xs uppercase tracking-wide text-text/60">
                    <tr>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-medium text-text">
                          <button
                            type="button"
                            onClick={() => setDetailUserId(user.id)}
                            className="text-left text-primary hover:underline"
                          >
                            {user.name}
                          </button>
                          {user.role === 'merchant' && (
                            <span className="ml-2 text-xs text-text/50">
                              {user.productCount ?? 0} products
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-text/80">{user.email}</td>
                        <td className="px-4 py-3 capitalize text-text/80">{user.role}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={user.status} />
                          {user.status === 'banned' && user.banReason && (
                            <p className="mt-1 text-xs text-text/50">{user.banReason}</p>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setDetailUserId(user.id)}
                            >
                              View
                            </Button>
                            {user.status === 'banned' ? (
                              <Button
                                size="sm"
                                variant="secondary"
                                disabled={busyId === user.id}
                                onClick={() => handleUnban(user)}
                              >
                                Unban
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                variant="danger"
                                disabled={busyId === user.id}
                                onClick={() => handleBan(user)}
                              >
                                Ban
                              </Button>
                            )}
                            {user.role === 'merchant' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={busyId === user.id}
                                onClick={() => handleRemove(user)}
                              >
                                Remove
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      ) : (
        <>
          <form
            className="mb-4 flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault()
              setProductQuery(productSearch.trim())
            }}
          >
            <input
              type="search"
              value={productSearch}
              onChange={(event) => setProductSearch(event.target.value)}
              placeholder="Search products by name, category or brand"
              className="h-9 w-full max-w-md rounded-lg border border-border bg-bg px-3 text-sm text-text outline-none focus:border-primary"
            />
            <Button size="sm" type="submit">
              Search
            </Button>
            {productQuery && (
              <Button
                size="sm"
                variant="ghost"
                type="button"
                onClick={() => {
                  setProductSearch('')
                  setProductQuery('')
                }}
              >
                Clear
              </Button>
            )}
          </form>

          <Card className="overflow-hidden p-0">
            {productsIsLoading ? (
              <p className="p-6 text-sm text-text/70">Loading…</p>
            ) : products.length === 0 ? (
              <p className="p-6 text-sm text-text/70">No products found.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-border bg-surface/50 text-xs uppercase tracking-wide text-text/60">
                    <tr>
                      <th className="px-4 py-3">Product</th>
                      <th className="px-4 py-3">Merchant</th>
                      <th className="px-4 py-3">Category</th>
                      <th className="px-4 py-3 text-right">Price</th>
                      <th className="px-4 py-3 text-right">Stock</th>
                      <th className="px-4 py-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((product) => (
                      <tr key={product.id} className="border-b border-border/60 last:border-0">
                        <td className="px-4 py-3 font-medium text-text">{product.name}</td>
                        <td className="px-4 py-3 text-text/80">
                          {product.merchant?.name || '—'}
                          {product.merchant?.status === 'banned' && (
                            <span className="ml-1 text-xs text-danger">(banned)</span>
                          )}
                        </td>
                        <td className="px-4 py-3 capitalize text-text/80">{product.category}</td>
                        <td className="px-4 py-3 text-right text-text">
                          {formatCurrency(product.price)}
                        </td>
                        <td className="px-4 py-3 text-right text-text/80">{product.stock}</td>
                        <td className="px-4 py-3">
                          <span
                            className={
                              'inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                              (product.isActive
                                ? 'bg-success/15 text-success'
                                : 'bg-text/10 text-text/60')
                            }
                          >
                            {product.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </>
      )}

      {detailUserId && (
        <AdminUserDetailModal userId={detailUserId} onClose={() => setDetailUserId(null)} />
      )}
    </div>
  )
}
