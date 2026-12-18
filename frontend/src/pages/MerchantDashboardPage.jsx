import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { StatCard } from '../components/merchant/StatCard'
import { ProductImage } from '../components/catalogue/ProductCard'
import { AlertIcon, BoxIcon, PlusIcon, ProductsIcon, TrendIcon } from '../components/ui/icons'
import { useAuth } from '../hooks/useAuth'
import { fetchMyProducts } from '../services/productApi'
import { parseApiError } from '../utilities/apiError'
import { formatCategory, formatCurrency, formatDate, formatNumber } from '../utilities/format'

const LOW_STOCK_THRESHOLD = 5
const PAGE_SIZE = 100

/** Merchant landing area: catalogue health at a glance plus quick actions. */
export function MerchantDashboardPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [products, setProducts] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setIsLoading(true)
      setError(null)
      try {
        const result = await fetchMyProducts({ page: 1, pageSize: PAGE_SIZE })
        if (cancelled) return
        const catalogue = [...result.data]
        const pageCount = Math.ceil(result.total / result.pageSize)

        for (let page = 2; page <= pageCount; page += 1) {
          const next = await fetchMyProducts({ page, pageSize: PAGE_SIZE })
          if (cancelled) return
          if (next.data.length === 0) {
            throw new Error('Your catalogue changed while loading. Please try again.')
          }
          catalogue.push(...next.data)
        }

        if (catalogue.length !== result.total) {
          throw new Error('Your catalogue changed while loading. Please try again.')
        }
        setProducts(catalogue)
      } catch (requestError) {
        if (!cancelled) {
          setError(parseApiError(requestError, 'Unable to load your catalogue.').message)
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [attempt])

  const stats = useMemo(() => {
    const active = products.filter((product) => product.isActive)

    return {
      active: active.length,
      archived: products.length - active.length,
      outOfStock: active.filter((product) => product.stock === 0),
      lowStock: active.filter(
        (product) => product.stock > 0 && product.stock <= LOW_STOCK_THRESHOLD,
      ),
      inventoryValue: active.reduce((sum, product) => sum + product.price * product.stock, 0),
    }
  }, [products])

  const recent = [...products]
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .slice(0, 5)
  const needsAttention = [...stats.outOfStock, ...stats.lowStock].slice(0, 5)
  const firstName = user?.name?.split(' ')[0] ?? 'there'

  return (
    <div className="mx-auto w-full max-w-7xl animate-fade-in-up space-y-6">
      <header className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-primary to-primary/70 px-6 py-8 text-white shadow-card sm:px-8">
        <div className="pointer-events-none absolute -right-10 -top-10 h-48 w-48 rounded-full bg-white/10" />
        <div className="pointer-events-none absolute -bottom-16 right-24 h-40 w-40 rounded-full bg-white/10" />
        <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-white/80">Merchant dashboard</p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
              Welcome back, {firstName}
            </h1>
            <p className="mt-2 max-w-md text-sm text-white/80">
              Here's how your catalogue is doing today.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/merchant/products')}
              className="rounded-lg border border-white/30 bg-white/10 px-4 py-2 text-sm font-medium text-white backdrop-blur transition-colors hover:bg-white/20"
            >
              View products
            </button>
            <button
              type="button"
              onClick={() => navigate('/merchant/products/new')}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-4 py-2 text-sm font-semibold text-primary shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <PlusIcon className="h-4 w-4" />
              New product
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-3 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger"
        >
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">{error}</span>
          <Button variant="secondary" size="sm" onClick={() => setAttempt((value) => value + 1)}>
            Try again
          </Button>
        </div>
      )}

      {!error && (
        <>
          {isLoading && (
            <p role="status" className="sr-only">
              Loading catalogue
            </p>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Total products"
              value={formatNumber(products.length)}
              hint={`${formatNumber(stats.archived)} archived`}
              icon={ProductsIcon}
              tone="primary"
              isLoading={isLoading}
            />
            <StatCard
              label="Live on storefront"
              value={formatNumber(stats.active)}
              hint="Visible to customers"
              icon={TrendIcon}
              tone="success"
              isLoading={isLoading}
            />
            <StatCard
              label="Needs restocking"
              value={formatNumber(stats.outOfStock.length + stats.lowStock.length)}
              hint={`${formatNumber(stats.outOfStock.length)} out of stock`}
              icon={AlertIcon}
              tone="danger"
              isLoading={isLoading}
            />
            <StatCard
              label="Inventory value"
              value={formatCurrency(stats.inventoryValue)}
              hint="Price × stock"
              icon={BoxIcon}
              tone="warning"
              isLoading={isLoading}
            />
          </div>

          <div className="grid gap-4 lg:grid-cols-3">
            <section className="rounded-xl border border-border bg-bg shadow-card lg:col-span-2">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-text">Recently updated</h2>
                <Link
                  to="/merchant/products"
                  className="text-sm font-medium text-primary hover:underline"
                >
                  View all
                </Link>
              </div>

              {isLoading ? (
                <ul className="divide-y divide-border">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <li key={index} className="flex items-center gap-3 px-4 py-3.5">
                      <div className="h-9 w-9 animate-pulse rounded-lg bg-surface" />
                      <div className="flex-1 space-y-2">
                        <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
                        <div className="h-3 w-1/4 animate-pulse rounded bg-surface" />
                      </div>
                    </li>
                  ))}
                </ul>
              ) : recent.length === 0 ? (
                <div className="px-4 py-12 text-center">
                  <p className="text-sm font-medium text-text">No products yet</p>
                  <p className="mt-1 text-sm text-muted">
                    Create your first product to start selling.
                  </p>
                  <Button className="mt-4" onClick={() => navigate('/merchant/products/new')}>
                    <PlusIcon className="h-4 w-4" />
                    New product
                  </Button>
                </div>
              ) : (
                <ul className="divide-y divide-border">
                  {recent.map((product) => (
                    <li
                      key={product.id}
                      className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface/50"
                    >
                      <ProductImage
                        key={product.imageUrl}
                        product={product}
                        className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-border p-1"
                        iconClassName="h-5 w-5"
                      />
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/merchant/products/${product.id}/edit`}
                          className="block truncate text-sm font-medium text-text hover:text-primary"
                        >
                          {product.name}
                        </Link>
                        <p className="truncate text-xs text-muted">
                          {formatCategory(product.category)} · {formatDate(product.updatedAt)}
                        </p>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1 sm:flex-row sm:items-center sm:gap-3">
                        <span className="text-sm font-medium tabular-nums text-text">
                          {formatCurrency(product.price)}
                        </span>
                        <Badge tone={product.isActive ? 'primary' : 'neutral'}>
                          {product.isActive ? 'Active' : 'Archived'}
                        </Badge>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-xl border border-border bg-bg shadow-card">
              <div className="border-b border-border px-4 py-3">
                <h2 className="text-sm font-semibold text-text">Needs attention</h2>
              </div>
              {isLoading ? (
                <div className="space-y-3 p-4">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <div key={index} className="h-10 animate-pulse rounded bg-surface" />
                  ))}
                </div>
              ) : needsAttention.length === 0 ? (
                <p className="px-4 py-10 text-center text-sm text-muted">
                  Every live product is in stock.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {needsAttention.map((product) => (
                    <li key={product.id} className="flex items-center gap-3 px-4 py-3">
                      <div className="min-w-0 flex-1">
                        <Link
                          to={`/merchant/products/${product.id}/edit`}
                          className="block truncate text-sm font-medium text-text hover:text-primary"
                        >
                          {product.name}
                        </Link>
                        <p className="text-xs text-muted">{formatCategory(product.category)}</p>
                      </div>
                      <Badge tone={product.stock === 0 ? 'danger' : 'warning'}>
                        {product.stock === 0 ? 'Out of stock' : `${product.stock} left`}
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  )
}
