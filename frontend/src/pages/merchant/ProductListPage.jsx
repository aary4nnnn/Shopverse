import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Modal } from '../../components/ui/Modal'
import { Select } from '../../components/ui/Select'
import { PageHeader } from '../../components/merchant/PageHeader'
import { StatCard } from '../../components/merchant/StatCard'
import {
  AlertIcon,
  ArchiveIcon,
  BoxIcon,
  EditIcon,
  PlusIcon,
  ProductsIcon,
  RestoreIcon,
  SearchIcon,
  TrendIcon,
} from '../../components/ui/icons'
import { useDebounce } from '../../hooks/useDebounce'
import {
  archiveProduct,
  fetchMyProducts,
  restoreProduct,
} from '../../services/productApi'
import { parseApiError } from '../../utilities/apiError'
import { formatCategory, formatCurrency, formatDate, formatNumber } from '../../utilities/format'
import { cn } from '../../utilities/cn'

const PAGE_SIZE = 10
const LOW_STOCK_THRESHOLD = 5
const EMPTY_RESULT = { data: [], total: 0, page: 1, pageSize: PAGE_SIZE }

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'archived', label: 'Archived' },
]

function stockTone(product) {
  if (product.stock === 0) return 'danger'
  if (product.stock <= LOW_STOCK_THRESHOLD) return 'warning'
  return 'success'
}

function stockLabel(product) {
  if (product.stock === 0) return 'Out of stock'
  if (product.stock <= LOW_STOCK_THRESHOLD) return `Low · ${product.stock}`
  return `${formatNumber(product.stock)} in stock`
}

function Thumbnail({ product, className }) {
  const [failed, setFailed] = useState(false)

  if (!product.imageUrl || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-lg border border-border bg-surface text-muted',
          className,
        )}
      >
        <BoxIcon className="h-5 w-5" />
      </div>
    )
  }

  return (
    <img
      src={product.imageUrl}
      alt=""
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('rounded-lg border border-border bg-surface object-contain p-2', className)}
    />
  )
}

function RowActions({ product, onEdit, onArchive, onRestore, isBusy }) {
  return (
    <div className="flex items-center justify-end gap-1">
      <button
        type="button"
        onClick={onEdit}
        title="Edit product"
        aria-label={`Edit ${product.name}`}
        className="rounded-md p-1.5 text-muted transition-colors hover:bg-surface hover:text-text"
      >
        <EditIcon className="h-[18px] w-[18px]" />
      </button>
      {product.isActive ? (
        <button
          type="button"
          onClick={onArchive}
          disabled={isBusy}
          title="Archive product"
          aria-label={`Archive ${product.name}`}
          className="rounded-md p-1.5 text-muted transition-colors hover:bg-danger/10 hover:text-danger disabled:opacity-50"
        >
          <ArchiveIcon className="h-[18px] w-[18px]" />
        </button>
      ) : (
        <button
          type="button"
          onClick={onRestore}
          disabled={isBusy}
          title="Restore product"
          aria-label={`Restore ${product.name}`}
          className="rounded-md p-1.5 text-muted transition-colors hover:bg-accent/10 hover:text-accent disabled:opacity-50"
        >
          <RestoreIcon className="h-[18px] w-[18px]" />
        </button>
      )}
    </div>
  )
}

/**
 * Merchant product catalogue: searchable, filterable, paginated table of
 * the merchant's own products (including archived ones) with inline edit,
 * archive and restore actions (User Story 2, FR-018–FR-022).
 */
export function ProductListPage() {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('all')
  const [category, setCategory] = useState('')
  const [page, setPage] = useState(1)
  const [reloadCount, setReloadCount] = useState(0)

  const [loaded, setLoaded] = useState(null)
  const [actionError, setActionError] = useState(null)
  const [pendingProduct, setPendingProduct] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const debouncedSearch = useDebounce(search, 350)

  // Identifies the query the current render wants; `loaded.key` records the
  // query the data in state came from, so loading is derived, never set
  // synchronously inside the effect.
  const queryKey = JSON.stringify([page, debouncedSearch, status, category, reloadCount])

  useEffect(() => {
    let cancelled = false
    const [nextPage, nextSearch, nextStatus, nextCategory] = JSON.parse(queryKey)

    async function run() {
      try {
        const data = await fetchMyProducts({
          page: nextPage,
          pageSize: PAGE_SIZE,
          q: nextSearch || undefined,
          status: nextStatus === 'all' ? undefined : nextStatus,
          category: nextCategory || undefined,
        })
        if (!cancelled) setLoaded({ key: queryKey, result: data, error: null })
      } catch (requestError) {
        if (!cancelled) {
          setLoaded({
            key: queryKey,
            result: EMPTY_RESULT,
            error: parseApiError(requestError, 'Unable to load your products.').message,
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
  const error = actionError ?? loaded?.error ?? null

  const categories = useMemo(() => {
    const values = new Set(result.data.map((item) => item.category).filter(Boolean))
    if (category) values.add(category)
    return [...values].sort()
  }, [result.data, category])

  const stats = useMemo(() => {
    const active = result.data.filter((product) => product.isActive)
    return {
      total: result.total,
      active: active.length,
      outOfStock: active.filter((product) => product.stock === 0).length,
      inventoryValue: active.reduce((sum, product) => sum + product.price * product.stock, 0),
    }
  }, [result])

  const totalPages = Math.max(1, Math.ceil(result.total / (result.pageSize || PAGE_SIZE)))
  const rangeStart = result.total === 0 ? 0 : (result.page - 1) * result.pageSize + 1
  const rangeEnd = Math.min(result.page * result.pageSize, result.total)
  const isFiltered = Boolean(debouncedSearch || category || status !== 'all')

  function applyFilter(setter) {
    return (value) => {
      setActionError(null)
      setPage(1)
      setter(value)
    }
  }

  const reload = () => setReloadCount((count) => count + 1)

  function clearFilters() {
    setActionError(null)
    setPage(1)
    setSearch('')
    setCategory('')
    setStatus('all')
  }

  async function handleArchive() {
    if (!pendingProduct) return
    setBusyId(pendingProduct.id)

    try {
      await archiveProduct(pendingProduct.id)
      setPendingProduct(null)
      setActionError(null)
      reload()
    } catch (requestError) {
      setActionError(parseApiError(requestError, 'Unable to archive this product.').message)
    } finally {
      setBusyId(null)
    }
  }

  async function handleRestore(product) {
    setBusyId(product.id)

    try {
      await restoreProduct(product.id)
      setActionError(null)
      reload()
    } catch (requestError) {
      setActionError(parseApiError(requestError, 'Unable to restore this product.').message)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <PageHeader
        title="Products"
        description="Manage your catalogue, pricing and stock levels."
        actions={
          <Button onClick={() => navigate('/merchant/products/new')}>
            <PlusIcon className="h-4 w-4" />
            New product
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total products"
          value={formatNumber(stats.total)}
          icon={ProductsIcon}
          tone="primary"
          isLoading={isLoading}
        />
        <StatCard
          label="Active on storefront"
          value={formatNumber(stats.active)}
          hint="On this page"
          icon={TrendIcon}
          tone="success"
          isLoading={isLoading}
        />
        <StatCard
          label="Out of stock"
          value={formatNumber(stats.outOfStock)}
          hint="Needs restocking"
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

      <div className="overflow-hidden rounded-xl border border-border bg-bg shadow-card">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div
            role="tablist"
            aria-label="Filter products by status"
            className="inline-flex w-full rounded-lg border border-border bg-surface p-0.5 sm:w-auto"
          >
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={status === tab.value}
                onClick={() => applyFilter(setStatus)(tab.value)}
                className={cn(
                  'flex-1 rounded-[6px] px-3 py-1.5 text-sm font-medium transition-colors sm:flex-none',
                  status === tab.value
                    ? 'bg-bg text-text shadow-sm'
                    : 'text-muted hover:text-text',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="sm:w-64">
              <Input
                type="search"
                value={search}
                onChange={(event) => applyFilter(setSearch)(event.target.value)}
                placeholder="Search products…"
                aria-label="Search products"
                leading={<SearchIcon className="h-4 w-4" />}
              />
            </div>
            <div className="sm:w-48">
              <Select
                value={category}
                onChange={(event) => applyFilter(setCategory)(event.target.value)}
                aria-label="Filter by category"
              >
                <option value="">All categories</option>
                {categories.map((value) => (
                  <option key={value} value={value}>
                    {formatCategory(value)}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 border-b border-border bg-danger/5 px-4 py-3 text-sm text-danger">
            <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isLoading ? (
          <ul className="divide-y divide-border">
            {Array.from({ length: 5 }).map((_, index) => (
              <li key={index} className="flex items-center gap-4 px-4 py-4">
                <div className="h-10 w-10 shrink-0 animate-pulse rounded-lg bg-surface" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
                  <div className="h-3 w-1/5 animate-pulse rounded bg-surface" />
                </div>
                <div className="hidden h-3 w-16 animate-pulse rounded bg-surface sm:block" />
              </li>
            ))}
          </ul>
        ) : result.data.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface text-muted">
              <ProductsIcon className="h-6 w-6" />
            </span>
            <h2 className="mt-4 text-base font-semibold text-text">
              {isFiltered ? 'No products match these filters' : 'No products yet'}
            </h2>
            <p className="mt-1 max-w-sm text-sm text-muted">
              {isFiltered
                ? 'Try a different search term, category or status.'
                : 'Add your first product to start selling on Shopverse.'}
            </p>
            <div className="mt-5">
              {isFiltered ? (
                <Button
                  variant="secondary"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              ) : (
                <Button onClick={() => navigate('/merchant/products/new')}>
                  <PlusIcon className="h-4 w-4" />
                  New product
                </Button>
              )}
            </div>
          </div>
        ) : (
          <>
            <div className="relative hidden overflow-x-auto overscroll-x-contain md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-border bg-surface/60 text-left text-xs font-semibold uppercase tracking-wide text-muted">
                  <th scope="col" className="px-4 py-3">
                    Product
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Category
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    Price
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Stock
                  </th>
                  <th scope="col" className="px-4 py-3">
                    Status
                  </th>
                  <th scope="col" className="hidden px-4 py-3 lg:table-cell">
                    Updated
                  </th>
                  <th scope="col" className="px-4 py-3 text-right">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {result.data.map((product) => (
                  <tr key={product.id} className="transition-colors hover:bg-surface/50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <Thumbnail product={product} className="h-10 w-10 shrink-0" />
                        <div className="min-w-0">
                          <Link
                            to={`/merchant/products/${product.id}/edit`}
                            className="block truncate font-medium text-text hover:text-primary"
                          >
                            {product.name}
                          </Link>
                          <p className="truncate text-xs text-muted">{product.description}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">{formatCategory(product.category)}</td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-text">
                      {formatCurrency(product.price)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge tone={stockTone(product)}>{stockLabel(product)}</Badge>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <Badge tone={product.isActive ? 'primary' : 'neutral'}>
                        {product.isActive ? 'Active' : 'Archived'}
                      </Badge>
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-muted lg:table-cell">
                      {formatDate(product.updatedAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <RowActions
                        product={product}
                        isBusy={busyId === product.id}
                        onEdit={() => navigate(`/merchant/products/${product.id}/edit`)}
                        onArchive={() => setPendingProduct(product)}
                        onRestore={() => handleRestore(product)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>

            <ul className="divide-y divide-border md:hidden">
              {result.data.map((product) => (
                <li key={product.id} className="flex gap-3 p-4">
                  <Thumbnail product={product} className="h-14 w-14 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        to={`/merchant/products/${product.id}/edit`}
                        className="truncate font-medium text-text"
                      >
                        {product.name}
                      </Link>
                      <span className="shrink-0 font-medium tabular-nums text-text">
                        {formatCurrency(product.price)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      {formatCategory(product.category)}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <Badge tone={stockTone(product)}>{stockLabel(product)}</Badge>
                      <Badge tone={product.isActive ? 'primary' : 'neutral'}>
                        {product.isActive ? 'Active' : 'Archived'}
                      </Badge>
                      <div className="ml-auto">
                        <RowActions
                          product={product}
                          isBusy={busyId === product.id}
                          onEdit={() => navigate(`/merchant/products/${product.id}/edit`)}
                          onArchive={() => setPendingProduct(product)}
                          onRestore={() => handleRestore(product)}
                        />
                      </div>
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="flex flex-col items-center justify-between gap-3 border-t border-border px-4 py-3 sm:flex-row">
              <p className="text-xs text-muted">
                Showing <span className="font-medium text-text">{rangeStart}</span>–
                <span className="font-medium text-text">{rangeEnd}</span> of{' '}
                <span className="font-medium text-text">{formatNumber(result.total)}</span>{' '}
                products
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
        isOpen={Boolean(pendingProduct)}
        onClose={() => setPendingProduct(null)}
        title="Archive this product?"
      >
        <p className="text-sm text-muted">
          <span className="font-medium text-text">{pendingProduct?.name}</span> will be removed
          from the storefront. Past orders keep their record, and you can restore it at any time.
        </p>
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={() => setPendingProduct(null)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={handleArchive} disabled={busyId !== null}>
            {busyId ? 'Archiving…' : 'Archive product'}
          </Button>
        </div>
      </Modal>
    </div>
  )
}
