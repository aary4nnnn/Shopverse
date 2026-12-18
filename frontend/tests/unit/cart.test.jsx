/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { CartContext } from '../../src/context/CartContext'
import { ToastContext } from '../../src/context/ToastContext'
import { AuthContext } from '../../src/context/AuthContext'
import { CartPage } from '../../src/pages/CartPage'
import { ProductDetailPage } from '../../src/pages/ProductDetailPage'

vi.mock('../../src/services/productApi', () => ({
  fetchProducts: vi.fn(),
  fetchProduct: vi.fn(),
}))

vi.mock('../../src/services/reviewApi', () => ({
  fetchReviews: vi.fn().mockResolvedValue({ data: [], total: 0, page: 1, pageSize: 10 }),
  createReview: vi.fn(),
  updateReview: vi.fn(),
  deleteReview: vi.fn(),
}))

import { fetchProduct, fetchProducts } from '../../src/services/productApi'

const LINE = {
  productId: 'p1',
  quantity: 2,
  name: 'Brass Arc Floor Lamp',
  description: 'Brushed-brass arc lamp.',
  imageUrl: 'https://cdn.example.com/lamp.png',
  category: 'home-living',
  price: 189,
  stock: 21,
  isAvailable: true,
  exceedsStock: false,
  lineSubtotal: 378,
}

const SECOND_LINE = {
  ...LINE,
  productId: 'p2',
  name: 'Walnut Coffee Table',
  price: 449,
  quantity: 1,
  stock: 8,
  lineSubtotal: 449,
}

function cartValue(overrides = {}) {
  const items = overrides.items ?? [LINE]
  const cart = {
    items,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + item.lineSubtotal, 0),
    hasUnavailableItems: items.some((item) => !item.isAvailable || item.exceedsStock),
    ...(overrides.cart ?? {}),
  }

  return {
    cart,
    items: cart.items,
    total: cart.total,
    itemCount: cart.itemCount,
    totalQuantity: cart.totalQuantity,
    hasUnavailableItems: cart.hasUnavailableItems,
    isLoading: false,
    isBusy: false,
    isPending: () => false,
    error: null,
    clearError: vi.fn(),
    refresh: vi.fn().mockResolvedValue({ ok: true }),
    addItem: vi.fn().mockResolvedValue({ ok: true }),
    updateItem: vi.fn().mockResolvedValue({ ok: true }),
    removeItem: vi.fn().mockResolvedValue({ ok: true }),
    clear: vi.fn().mockResolvedValue({ ok: true }),
    ...overrides,
  }
}

function toastValue() {
  return {
    toasts: [],
    dismiss: vi.fn(),
    notify: vi.fn(),
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  }
}

function renderCart(cart) {
  return render(
    <ToastContext.Provider value={toastValue()}>
      <CartContext.Provider value={cart}>
        <MemoryRouter>
          <CartPage />
        </MemoryRouter>
      </CartContext.Provider>
    </ToastContext.Provider>,
  )
}

function renderDetail(cart, auth = { user: { id: 'c1', role: 'customer' }, isLoading: false }) {
  return render(
    <ToastContext.Provider value={toastValue()}>
      <AuthContext.Provider value={auth}>
        <CartContext.Provider value={cart}>
          <MemoryRouter initialEntries={['/products/p1']}>
            <Routes>
              <Route path="/products/:id" element={<ProductDetailPage />} />
            </Routes>
          </MemoryRouter>
        </CartContext.Provider>
      </AuthContext.Provider>
    </ToastContext.Provider>,
  )
}

describe('CartPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists each line with its unit price and line subtotal', () => {
    renderCart(cartValue({ items: [LINE, SECOND_LINE] }))

    expect(screen.getByRole('link', { name: 'Brass Arc Floor Lamp' })).toBeInTheDocument()
    expect(screen.getByText('$189.00 each')).toBeInTheDocument()
    expect(screen.getByText('$378.00')).toBeInTheDocument()
    expect(screen.getByText('$449.00')).toBeInTheDocument()
  })

  it('totals the cart and counts items in the summary', () => {
    renderCart(cartValue({ items: [LINE, SECOND_LINE] }))

    expect(screen.getByText('Subtotal (3 items)')).toBeInTheDocument()
    // The summary prints the same figure as subtotal and as the grand total.
    expect(screen.getAllByText('$827.00')).toHaveLength(2)
    expect(screen.getByText('3 items ready for checkout.')).toBeInTheDocument()
  })

  it('uses the singular noun for a single unit', () => {
    renderCart(cartValue({ items: [{ ...LINE, quantity: 1, lineSubtotal: 189 }] }))

    expect(screen.getByText('Subtotal (1 item)')).toBeInTheDocument()
    expect(screen.getByText('1 item ready for checkout.')).toBeInTheDocument()
  })

  it('increments a line quantity through the API', async () => {
    const user = userEvent.setup()
    const cart = cartValue()

    renderCart(cart)
    await user.click(
      screen.getByRole('button', { name: 'Increase quantity of Brass Arc Floor Lamp' }),
    )

    expect(cart.updateItem).toHaveBeenCalledWith('p1', 3)
  })

  it('decrements a line quantity through the API', async () => {
    const user = userEvent.setup()
    const cart = cartValue()

    renderCart(cart)
    await user.click(
      screen.getByRole('button', { name: 'Decrease quantity of Brass Arc Floor Lamp' }),
    )

    expect(cart.updateItem).toHaveBeenCalledWith('p1', 1)
  })

  it('never lets the shopper exceed available stock', async () => {
    const user = userEvent.setup()
    const cart = cartValue({
      items: [{ ...LINE, quantity: 21, lineSubtotal: 3969 }],
    })

    renderCart(cart)
    const increase = screen.getByRole('button', {
      name: 'Increase quantity of Brass Arc Floor Lamp',
    })

    expect(increase).toBeDisabled()
    await user.click(increase)
    expect(cart.updateItem).not.toHaveBeenCalled()
  })

  it('removes a line and announces it', async () => {
    const user = userEvent.setup()
    const cart = cartValue()

    renderCart(cart)
    await user.click(
      screen.getByRole('button', { name: 'Remove Brass Arc Floor Lamp from cart' }),
    )

    expect(cart.removeItem).toHaveBeenCalledWith('p1')
  })

  it('clears the whole cart', async () => {
    const user = userEvent.setup()
    const cart = cartValue()

    renderCart(cart)
    await user.click(screen.getByRole('button', { name: 'Clear cart' }))

    expect(cart.clear).toHaveBeenCalledTimes(1)
  })

  it('shows the empty state with a catalogue call to action', () => {
    renderCart(cartValue({ items: [] }))

    expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Start shopping/ })).toHaveAttribute(
      'href',
      '/catalogue',
    )
    expect(screen.queryByRole('button', { name: 'Clear cart' })).not.toBeInTheDocument()
  })

  it('offers no checkout path at all while the cart is empty', () => {
    renderCart(cartValue({ items: [] }))

    expect(screen.queryByRole('link', { name: /Proceed to checkout/ })).not.toBeInTheDocument()
    expect(screen.getByText('Nothing here yet.')).toBeInTheDocument()
  })

  it('warns about a line whose stock dropped below the saved quantity', () => {
    renderCart(
      cartValue({
        items: [{ ...LINE, quantity: 9, stock: 3, exceedsStock: true, lineSubtotal: 1701 }],
      }),
    )

    expect(screen.getByText(/Only 3 left in stock — lower the quantity/)).toBeInTheDocument()
    expect(
      screen.getByText('Resolve the highlighted items above before you can continue.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Proceed to checkout/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    )
  })

  it('warns when a product in the cart is no longer available', () => {
    renderCart(
      cartValue({
        items: [{ ...LINE, isAvailable: false, price: 0, stock: 0, lineSubtotal: 0 }],
      }),
    )

    expect(
      screen.getByText('This product is no longer available. Remove it to continue.'),
    ).toBeInTheDocument()
  })

  it('flags low stock without blocking checkout', () => {
    renderCart(cartValue({ items: [{ ...LINE, quantity: 1, stock: 4, lineSubtotal: 189 }] }))

    expect(screen.getByText('Only 4 left in stock')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Proceed to checkout/ })).toHaveAttribute(
      'aria-disabled',
      'false',
    )
  })

  it('shows a dismissible, retryable error banner', async () => {
    const user = userEvent.setup()
    const cart = cartValue({ error: 'Only 2 unit(s) of Brass Arc Floor Lamp are available' })

    renderCart(cart)

    expect(screen.getByRole('alert')).toHaveTextContent(/Only 2 unit/)

    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(cart.refresh).toHaveBeenCalledTimes(1)

    await user.click(screen.getByRole('button', { name: 'Dismiss error' }))
    expect(cart.clearError).toHaveBeenCalledTimes(1)
  })

  it('renders a loading skeleton before the cart arrives', () => {
    renderCart(cartValue({ items: [], isLoading: true }))

    expect(screen.getByText('Loading your cart…')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Your cart is empty' })).not.toBeInTheDocument()
  })

  it('disables the line controls while that line is updating', () => {
    renderCart(cartValue({ isPending: (id) => id === 'p1' }))

    expect(
      screen.getByRole('button', { name: 'Increase quantity of Brass Arc Floor Lamp' }),
    ).toBeDisabled()
    expect(
      screen.getByRole('button', { name: 'Remove Brass Arc Floor Lamp from cart' }),
    ).toBeDisabled()
  })
})

describe('Add to cart from the product page', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    fetchProduct.mockResolvedValue({
      id: 'p1',
      name: 'Brass Arc Floor Lamp',
      description: 'Brushed-brass arc lamp with a marble base.',
      price: 189,
      category: 'home-living',
      imageUrl: '',
      stock: 21,
      isActive: true,
      averageRating: 4.5,
    })
    fetchProducts.mockResolvedValue({ data: [] })
  })

  it('adds a single unit for a signed-in customer', async () => {
    const user = userEvent.setup()
    const cart = cartValue({ items: [] })

    renderDetail(cart)

    await user.click(await screen.findByRole('button', { name: /Add to cart/ }))
    expect(cart.addItem).toHaveBeenCalledWith('p1', 1)
  })

  it('swaps the button for quantity controls once the product is in the cart', async () => {
    const cart = cartValue({ items: [LINE] })

    renderDetail(cart)

    expect(
      await screen.findByRole('button', { name: 'Increase quantity of Brass Arc Floor Lamp' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Add to cart/ })).not.toBeInTheDocument()
    expect(screen.getByText(/\$378\.00/)).toBeInTheDocument()
  })

  it('removes the line when the quantity is stepped down to zero', async () => {
    const user = userEvent.setup()
    const cart = cartValue({ items: [{ ...LINE, quantity: 1, lineSubtotal: 189 }] })

    renderDetail(cart)

    await user.click(
      await screen.findByRole('button', { name: 'Decrease quantity of Brass Arc Floor Lamp' }),
    )

    expect(cart.removeItem).toHaveBeenCalledWith('p1')
    expect(cart.updateItem).not.toHaveBeenCalled()
  })

  it('caps the stepper at the current stock and says so', async () => {
    const cart = cartValue({ items: [{ ...LINE, quantity: 21, lineSubtotal: 3969 }] })

    renderDetail(cart)

    expect(
      await screen.findByRole('button', { name: 'Increase quantity of Brass Arc Floor Lamp' }),
    ).toBeDisabled()
    expect(screen.getByText('Maximum available stock reached')).toBeInTheDocument()
  })

  it('surfaces a rejected add as an inline error', async () => {
    const user = userEvent.setup()
    const cart = cartValue({
      items: [],
      addItem: vi.fn().mockResolvedValue({ ok: false, error: 'Only 1 unit(s) are available' }),
    })

    renderDetail(cart)

    await user.click(await screen.findByRole('button', { name: /Add to cart/ }))
    expect(await screen.findByText('Only 1 unit(s) are available')).toBeInTheDocument()
  })

  it('refuses to offer add-to-cart for an out-of-stock product', async () => {
    fetchProduct.mockResolvedValue({
      id: 'p1',
      name: 'Raw Wildflower Honey',
      description: 'Unfiltered wildflower honey.',
      price: 18,
      category: 'grocery',
      imageUrl: '',
      stock: 0,
      isActive: true,
      averageRating: 4.5,
    })

    renderDetail(cartValue({ items: [] }))

    expect(await screen.findByRole('button', { name: /Add to cart/ })).toBeDisabled()
  })

  it('hides cart controls from merchants and anonymous visitors', async () => {
    renderDetail(cartValue({ items: [] }), { user: { id: 'm1', role: 'merchant' }, isLoading: false })

    await screen.findByRole('heading', { name: 'Brass Arc Floor Lamp' })
    expect(screen.queryByRole('button', { name: /Add to cart/ })).not.toBeInTheDocument()

    cleanup()
    renderDetail(cartValue({ items: [] }), { user: null, isLoading: false })

    await screen.findByRole('heading', { name: 'Brass Arc Floor Lamp' })
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Add to cart/ })).not.toBeInTheDocument(),
    )
  })
})
