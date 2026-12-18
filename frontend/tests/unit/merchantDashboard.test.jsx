/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import App from '../../src/App'
import { AuthContext } from '../../src/context/AuthContext'
import { ThemeProvider } from '../../src/context/ThemeContext'
import { fetchMyProducts } from '../../src/services/productApi'

vi.mock('../../src/services/productApi', () => ({
  fetchMyProducts: vi.fn(),
}))
vi.mock('../../src/components/ui/ThemeToggle', () => ({
  ThemeToggle: () => null,
}))

const product = (overrides = {}) => ({
  id: 'p1',
  name: 'Desk lamp',
  category: 'home',
  price: 12.5,
  stock: 5,
  isActive: true,
  updatedAt: '2026-11-19T10:00:00Z',
  ...overrides,
})

function renderDashboard(path = '/merchant') {
  return render(
    <AuthContext.Provider
      value={{
        user: { id: 'm1', name: 'Sam Merchant', email: 'sam@example.com', role: 'merchant' },
        isLoading: false,
        logout: vi.fn(),
      }}
    >
      <ThemeProvider>
        <MemoryRouter initialEntries={[path]}>
          <App />
        </MemoryRouter>
      </ThemeProvider>
    </AuthContext.Provider>,
  )
}

beforeEach(() => {
  vi.resetAllMocks()
})
afterEach(cleanup)

describe('merchant dashboard', () => {
  it.each(['/merchant', '/merchant/dashboard'])('opens the overview at %s', async (path) => {
    fetchMyProducts.mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 100 })
    renderDashboard(path)

    expect(await screen.findByText('No products yet')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Welcome back, Sam' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: 'Orders' })).toHaveAttribute('href', '/merchant/orders')
    expect(screen.getByRole('link', { name: 'Coupons' })).toHaveAttribute(
      'href',
      '/merchant/coupons',
    )
  })

  it('counts inventory and restocking across every page, excluding archived stock', async () => {
    const firstPage = Array.from({ length: 100 }, (_, index) =>
      product({ id: `p${index}`, name: `Product ${index}`, stock: 10, price: 2 }),
    )
    fetchMyProducts
      .mockResolvedValueOnce({ data: firstPage, total: 103, page: 1, pageSize: 100 })
      .mockResolvedValueOnce({
        data: [
          product({ id: 'low', name: 'Low stock lamp' }),
          product({ id: 'out', name: 'Empty shelf', stock: 0 }),
          product({ id: 'archived', name: 'Old lamp', isActive: false, stock: 999 }),
        ],
        total: 103,
        page: 2,
        pageSize: 100,
      })
    renderDashboard()

    expect(await screen.findByText('103')).toBeInTheDocument()
    expect(screen.getByText('102')).toBeInTheDocument()
    expect(screen.getByText('1 archived')).toBeInTheDocument()
    expect(screen.getByText('$2,062.50')).toBeInTheDocument()
    const restocking = screen.getByText('Needs restocking').parentElement.parentElement
    expect(within(restocking).getByText('2')).toBeInTheDocument()
    const attention = screen.getByRole('heading', { name: 'Needs attention' }).closest('section')
    expect(within(attention).getByText('5 left')).toBeInTheDocument()
    expect(within(attention).getByText('Out of stock')).toBeInTheDocument()
    expect(within(attention).queryByText('Old lamp')).not.toBeInTheDocument()
    expect(fetchMyProducts).toHaveBeenNthCalledWith(2, { page: 2, pageSize: 100 })
  })

  it('does not present partial results as healthy inventory and supports retry', async () => {
    fetchMyProducts
      .mockResolvedValueOnce({ data: [product()], total: 2, page: 1, pageSize: 1 })
      .mockRejectedValueOnce(new Error('Network unavailable'))
    renderDashboard()

    expect(await screen.findByRole('alert')).toHaveTextContent('Network unavailable')
    expect(screen.queryByText('Every live product is in stock.')).not.toBeInTheDocument()
    expect(screen.queryByText('Total products')).not.toBeInTheDocument()
    expect(screen.queryByText('No products yet')).not.toBeInTheDocument()

    fetchMyProducts.mockResolvedValue({ data: [product()], total: 1, page: 1, pageSize: 100 })
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByText('$62.50')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('reports an incomplete paginated response rather than publishing partial totals', async () => {
    fetchMyProducts
      .mockResolvedValueOnce({ data: [product()], total: 2, page: 1, pageSize: 1 })
      .mockResolvedValueOnce({ data: [], total: 2, page: 2, pageSize: 1 })
    renderDashboard()

    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.queryByText('Inventory value')).not.toBeInTheDocument()
    expect(fetchMyProducts).toHaveBeenCalledTimes(2)
  })

  it('shows loading before resolving and replaces a broken product image with fallback art', async () => {
    let resolveRequest
    fetchMyProducts.mockReturnValue(
      new Promise((resolve) => {
        resolveRequest = resolve
      }),
    )
    renderDashboard()

    expect(screen.getByRole('status')).toHaveTextContent('Loading catalogue')
    expect(screen.queryByText('No products yet')).not.toBeInTheDocument()
    resolveRequest({
      data: [product({ imageUrl: 'https://example.com/lamp.jpg' })],
      total: 1,
      page: 1,
      pageSize: 100,
    })
    fireEvent.error(await screen.findByRole('img', { name: 'Desk lamp' }))
    expect(screen.getByRole('img', { name: /Desk lamp.*no image available/ })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Desk lamp' })[0]).toHaveAttribute(
      'href',
      '/merchant/products/p1/edit',
    )
  })
})
