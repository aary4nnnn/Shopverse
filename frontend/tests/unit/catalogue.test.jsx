/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../../src/services/productApi', () => ({
  fetchProducts: vi.fn(),
  fetchProduct: vi.fn(),
}))

vi.mock('../../src/services/searchApi', () => ({
  fetchSuggestions: vi.fn(() => Promise.resolve({ data: [] })),
  fetchTrendingSearches: vi.fn(() => Promise.resolve({ data: [] })),
  fetchSearchAlternatives: vi.fn(() => Promise.resolve({ data: [] })),
  recordSearch: vi.fn(() => Promise.resolve(null)),
}))

import { fetchProduct, fetchProducts } from '../../src/services/productApi'
import { fetchSuggestions } from '../../src/services/searchApi'
import { CataloguePage } from '../../src/pages/CataloguePage'
import { FilterBar } from '../../src/components/catalogue/FilterBar'
import { NavSearch } from '../../src/components/layout/NavSearch'
import { ProductDetailPage } from '../../src/pages/ProductDetailPage'

const IN_STOCK = {
  id: 'p1',
  name: 'Rose Gold Earrings',
  description: 'Hand-finished rose gold drop earrings.',
  price: 1299,
  category: 'accessories',
  imageUrl: 'https://cdn.example.com/earrings.png',
  stock: 7,
  isActive: true,
  averageRating: 4.5,
}

const OUT_OF_STOCK = {
  ...IN_STOCK,
  id: 'p2',
  name: 'Sold Out Lamp',
  category: 'lighting',
  imageUrl: '',
  stock: 0,
}

function page(data, overrides = {}) {
  return { data, page: 1, pageSize: 12, total: data.length, ...overrides }
}

function renderCatalogue(initialEntry = '/catalogue') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <NavSearch />
      <FilterBar />
      <Routes>
        <Route path="/catalogue" element={<CataloguePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

/**
 * The filter bar performs its own lightweight lookup for category options,
 * so assertions target the most recent paged catalogue request.
 */
function lastCatalogueQuery() {
  const calls = fetchProducts.mock.calls.filter(([args]) => args?.limit === 12)
  return calls.at(-1)?.[0]
}

function renderDetail(id = 'p1') {
  return render(
    <MemoryRouter initialEntries={[`/products/${id}`]}>
      <Routes>
        <Route path="/products/:id" element={<ProductDetailPage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('CataloguePage', () => {
  // The project runs vitest without globals, so RTL's auto-cleanup never
  // registers; unmount explicitly to keep each render isolated.
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loads the public catalogue without any authentication and renders a grid', async () => {
    fetchProducts.mockResolvedValue(page([IN_STOCK, OUT_OF_STOCK], { total: 2 }))

    renderCatalogue()

    expect(await screen.findByText('Rose Gold Earrings')).toBeInTheDocument()
    expect(screen.getByText('Sold Out Lamp')).toBeInTheDocument()
    expect(lastCatalogueQuery()).toEqual(
      expect.objectContaining({ page: 1, limit: 12, sort: 'newest' }),
    )
  })

  it('shows out-of-stock products with a badge instead of hiding them', async () => {
    fetchProducts.mockResolvedValue(page([IN_STOCK, OUT_OF_STOCK], { total: 2 }))

    renderCatalogue()

    expect(await screen.findByText('Out Of Stock')).toBeInTheDocument()
    expect(screen.getByText('In Stock')).toBeInTheDocument()
  })

  it('falls back to a placeholder when a product has no image', async () => {
    fetchProducts.mockResolvedValue(page([OUT_OF_STOCK]))

    renderCatalogue()

    // The card's image link is aria-hidden (it duplicates the title link),
    // so the placeholder is queried from the hidden accessibility tree.
    expect(
      await screen.findByRole('img', {
        name: /Sold Out Lamp — no image available/,
        hidden: true,
      }),
    ).toBeInTheDocument()
  })

  it('reports the visible product count', async () => {
    fetchProducts.mockResolvedValue(page([IN_STOCK, OUT_OF_STOCK], { total: 2 }))

    renderCatalogue()

    expect(await screen.findByText(/Showing 1–2 of 2 products/)).toBeInTheDocument()
  })

  it('only searches once the navbar keyword is submitted, then reveals the filter bar', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK]))

    renderCatalogue()
    await screen.findByText('Rose Gold Earrings')

    expect(screen.queryByLabelText('Category')).not.toBeInTheDocument()

    await user.type(screen.getByLabelText('Search products'), 'earrings')

    // Typing alone must not navigate or re-query the catalogue.
    expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ keyword: undefined }))

    await user.keyboard('{Enter}')

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ keyword: 'earrings' })),
    )
    expect(await screen.findByLabelText('Category')).toBeInTheDocument()
  })

  it('opens an autocomplete dropdown with debounced suggestions while typing', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK]))
    fetchSuggestions.mockResolvedValue({
      data: [
        { type: 'category', label: 'accessories', term: 'accessories', value: 'accessories' },
        { type: 'product', id: 'p1', label: 'Rose Gold Earrings', term: 'Rose Gold Earrings' },
      ],
    })

    renderCatalogue()
    await screen.findByText('Rose Gold Earrings')

    await user.click(screen.getByLabelText('Search products'))
    expect(await screen.findByRole('listbox', { name: 'Search suggestions' })).toBeInTheDocument()

    await user.keyboard('ear')

    expect(await screen.findByRole('option', { name: /accessories/ })).toBeInTheDocument()
    await waitFor(() => expect(fetchSuggestions).toHaveBeenCalledWith('ear', 8))
  })

  it('sends the selected category filter', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK, OUT_OF_STOCK], { total: 2 }))

    renderCatalogue('/catalogue?keyword=lamp')
    await screen.findByText('Rose Gold Earrings')

    await user.selectOptions(await screen.findByLabelText('Category'), 'lighting')

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ category: 'lighting' })),
    )
  })

  it('only sends price bounds once Apply is pressed', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK]))

    renderCatalogue('/catalogue?keyword=lamp')
    await screen.findByText('Rose Gold Earrings')

    await user.type(await screen.findByLabelText('Min price'), '100')
    await user.type(screen.getByLabelText('Max price'), '2000')

    expect(lastCatalogueQuery()).toEqual(
      expect.objectContaining({ minPrice: undefined, maxPrice: undefined }),
    )

    await user.click(screen.getByRole('button', { name: 'Apply' }))

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(
        expect.objectContaining({ minPrice: '100', maxPrice: '2000' }),
      ),
    )
  })

  it('sends the chosen sort option', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK]))

    renderCatalogue('/catalogue?keyword=lamp')
    await screen.findByText('Rose Gold Earrings')

    await user.selectOptions(await screen.findByLabelText('Sort by'), 'price_asc')

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ sort: 'price_asc' })),
    )
  })

  it('renders an empty state with a Clear Filters action and resets the query', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([], { total: 0 }))

    renderCatalogue()

    await user.type(screen.getByLabelText('Search products'), 'zzz')
    await user.keyboard('{Enter}')

    expect(await screen.findByText('No products match your filters')).toBeInTheDocument()

    const clear = await screen.findByRole('button', { name: 'Clear Filters' })
    await user.click(clear)

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ keyword: undefined })),
    )
  })

  it('renders an error state with a working Retry button', async () => {
    const user = userEvent.setup()
    fetchProducts.mockRejectedValueOnce(new Error('Network down'))

    renderCatalogue()

    expect(await screen.findByText('Network down')).toBeInTheDocument()

    fetchProducts.mockResolvedValue(page([IN_STOCK]))
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Rose Gold Earrings')).toBeInTheDocument()
  })

  it('paginates and requests the next page', async () => {
    const user = userEvent.setup()
    fetchProducts.mockResolvedValue(page([IN_STOCK], { total: 30 }))

    renderCatalogue()
    await screen.findByText('Rose Gold Earrings')

    await user.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(lastCatalogueQuery()).toEqual(expect.objectContaining({ page: 2 })),
    )
  })
})

describe('ProductDetailPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the product detail for an anonymous visitor', async () => {
    fetchProduct.mockResolvedValue(IN_STOCK)

    renderDetail('p1')

    expect(await screen.findByRole('heading', { name: 'Rose Gold Earrings' })).toBeInTheDocument()
    expect(screen.getByText('Hand-finished rose gold drop earrings.')).toBeInTheDocument()
    expect(screen.getByText('In Stock')).toBeInTheDocument()
    expect(screen.getByText('$1,299.00')).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Back to Catalogue/ })).toBeInTheDocument()
    expect(fetchProduct).toHaveBeenCalledWith('p1')
  })

  it('shows an out-of-stock message while still rendering the product', async () => {
    fetchProduct.mockResolvedValue(OUT_OF_STOCK)

    renderDetail('p2')

    expect(await screen.findByRole('heading', { name: 'Sold Out Lamp' })).toBeInTheDocument()
    expect(screen.getByText('Out Of Stock')).toBeInTheDocument()
    expect(screen.getByText(/currently out of stock/)).toBeInTheDocument()
  })

  it('renders a not-found state for an inactive or missing product', async () => {
    fetchProduct.mockRejectedValue({ response: { status: 404 } })

    renderDetail('gone')

    expect(await screen.findByRole('heading', { name: 'Product not found' })).toBeInTheDocument()
  })

  it('renders a not-found state for an invalid id', async () => {
    fetchProduct.mockRejectedValue({ response: { status: 404 } })

    renderDetail('not-a-valid-id')

    expect(await screen.findByRole('heading', { name: 'Product not found' })).toBeInTheDocument()
  })

  it('renders an error state with Retry for a non-404 failure', async () => {
    const user = userEvent.setup()
    fetchProduct.mockRejectedValueOnce({ response: { status: 500 }, message: 'Server exploded' })

    renderDetail('p1')

    expect(await screen.findByRole('heading', { name: 'Something went wrong' })).toBeInTheDocument()

    fetchProduct.mockResolvedValue(IN_STOCK)
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByRole('heading', { name: 'Rose Gold Earrings' })).toBeInTheDocument()
  })
})
