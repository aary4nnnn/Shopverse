/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

vi.mock('../../src/services/orderApi', () => ({
  placeOrder: vi.fn(),
  fetchMyOrders: vi.fn(),
  fetchOrder: vi.fn(),
  cancelOrder: vi.fn(),
  fetchMerchantOrders: vi.fn(),
  updateOrderStatus: vi.fn(),
}))

vi.mock('../../src/services/couponApi', () => ({
  validateCoupon: vi.fn(),
  fetchAvailableCoupons: vi.fn(),
}))

vi.mock('../../src/services/addressApi', () => ({
  fetchAddresses: vi.fn().mockResolvedValue({ data: [] }),
  createAddress: vi.fn().mockResolvedValue({ id: 'a1' }),
  updateAddress: vi.fn(),
  deleteAddress: vi.fn(),
  setDefaultAddress: vi.fn(),
}))

// The address book is driven by useAddresses -> useAuth, which these tests do
// not wrap in an AuthProvider. Stubbing the hook with an empty, settled book
// keeps the page on the manual address form that every case below fills in.
vi.mock('../../src/hooks/useAddresses', () => ({
  useAddresses: () => ({
    addresses: [],
    isLoading: false,
    error: null,
    refresh: vi.fn().mockResolvedValue(undefined),
    save: vi.fn(),
    remove: vi.fn(),
    makeDefault: vi.fn(),
  }),
}))

import { placeOrder } from '../../src/services/orderApi'
import { validateCoupon, fetchAvailableCoupons } from '../../src/services/couponApi'
import { CartContext } from '../../src/context/CartContext'
import { WalletContext } from '../../src/context/WalletContext'
import { ToastContext } from '../../src/context/ToastContext'
import { CheckoutPage } from '../../src/pages/CheckoutPage'

const LINE = {
  productId: 'p1',
  quantity: 2,
  name: 'Brass Arc Floor Lamp',
  imageUrl: '',
  category: 'home-living',
  price: 100,
  stock: 21,
  isAvailable: true,
  exceedsStock: false,
  lineSubtotal: 200,
}

const ADDRESS = {
  'Full name': 'Ada Lovelace',
  'Street address': '12 Analytical Way',
  City: 'London',
  'State / region': 'Greater London',
  'Postal code': 'E1 6AN',
}

function cartValue(overrides = {}) {
  const items = overrides.items ?? [LINE]
  const cart = {
    items,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    total: items.reduce((sum, item) => sum + item.lineSubtotal, 0),
    hasUnavailableItems: items.some((item) => !item.isAvailable || item.exceedsStock),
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
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
    ...overrides,
  }
}

function walletValue(balance = 0) {
  return {
    balance,
    transactions: [],
    isLoading: false,
    isRefreshing: false,
    error: null,
    refresh: vi.fn().mockResolvedValue(undefined),
  }
}

const toast = {
  toasts: [],
  dismiss: vi.fn(),
  notify: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}

function renderCheckout({ cart = cartValue(), wallet = walletValue() } = {}) {
  return render(
    <ToastContext.Provider value={toast}>
      <WalletContext.Provider value={wallet}>
        <CartContext.Provider value={cart}>
          <MemoryRouter initialEntries={['/checkout']}>
            <Routes>
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/cart" element={<div>Cart Page</div>} />
              <Route path="/orders/:id" element={<div>Order Detail</div>} />
            </Routes>
          </MemoryRouter>
        </CartContext.Provider>
      </WalletContext.Provider>
    </ToastContext.Provider>,
  )
}

async function fillAddress(user) {
  for (const [label, value] of Object.entries(ADDRESS)) {
    await user.clear(screen.getByLabelText(label))
    await user.type(screen.getByLabelText(label), value)
  }
}

describe('CheckoutPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    fetchAvailableCoupons.mockResolvedValue({ data: [] })
  })

  it('sends the shopper back to the cart when there is nothing to buy', () => {
    renderCheckout({ cart: cartValue({ items: [] }) })

    expect(screen.getByText('Cart Page')).toBeInTheDocument()
  })

  it('renders the order summary from the server-held cart', () => {
    renderCheckout()

    expect(screen.getByText('Brass Arc Floor Lamp')).toBeInTheDocument()
    expect(screen.getByText('2 × $100.00')).toBeInTheDocument()
    expect(screen.getByText('Subtotal (2 items)')).toBeInTheDocument()
    // Subtotal and grand total both read $200.00 while nothing is discounted.
    expect(screen.getAllByText('$200.00')).toHaveLength(3)
  })

  it('blocks submission and reports every missing address field', async () => {
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByText('Full name is required.')).toBeInTheDocument()
    expect(screen.getByText('Street address is required.')).toBeInTheDocument()
    expect(screen.getByText('City is required.')).toBeInTheDocument()
    expect(screen.getByText('State / region is required.')).toBeInTheDocument()
    expect(screen.getByText('Postal code is required.')).toBeInTheDocument()
    expect(placeOrder).not.toHaveBeenCalled()
  })

  it('rejects a single-character field as a boundary case', async () => {
    const user = userEvent.setup()
    renderCheckout()

    await fillAddress(user)
    await user.clear(screen.getByLabelText('City'))
    await user.type(screen.getByLabelText('City'), 'L')
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByText('City is required.')).toBeInTheDocument()
    expect(placeOrder).not.toHaveBeenCalled()
  })

  it('clears a field error as soon as the shopper corrects it', async () => {
    const user = userEvent.setup()
    renderCheckout()

    await user.click(screen.getByRole('button', { name: /Place order/ }))
    expect(await screen.findByText('City is required.')).toBeInTheDocument()

    await user.type(screen.getByLabelText('City'), 'London')
    await waitFor(() => expect(screen.queryByText('City is required.')).not.toBeInTheDocument())
  })

  it('places the order with the address and the selected payment method', async () => {
    const user = userEvent.setup()
    placeOrder.mockResolvedValue({ id: 'o1' })
    renderCheckout()

    await fillAddress(user)
    await user.click(screen.getByRole('radio', { name: /UPI/ }))
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    await waitFor(() =>
      expect(placeOrder).toHaveBeenCalledWith({
        shippingAddress: {
          fullName: 'Ada Lovelace',
          street: '12 Analytical Way',
          city: 'London',
          state: 'Greater London',
          postalCode: 'E1 6AN',
        },
        paymentMethod: 'upi',
        couponCode: undefined,
        walletAmount: undefined,
      }),
    )
    expect(await screen.findByText('Order Detail')).toBeInTheDocument()
  })

  it('defaults to card payment', async () => {
    const user = userEvent.setup()
    placeOrder.mockResolvedValue({ id: 'o1' })
    renderCheckout()

    await fillAddress(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    await waitFor(() =>
      expect(placeOrder).toHaveBeenCalledWith(
        expect.objectContaining({ paymentMethod: 'card' }),
      ),
    )
  })

  it('applies a valid coupon and shows the discounted total', async () => {
    const user = userEvent.setup()
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 50 })
    renderCheckout()

    await user.type(screen.getByPlaceholderText('Enter coupon code'), 'save50')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(await screen.findByText('SAVE50')).toBeInTheDocument()
    expect(screen.getByText('Coupon discount (SAVE50)')).toBeInTheDocument()
    expect(screen.getByText('$150.00')).toBeInTheDocument()
  })

  it('sends the applied coupon code with the order', async () => {
    const user = userEvent.setup()
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 50 })
    placeOrder.mockResolvedValue({ id: 'o1' })
    renderCheckout()

    await user.type(screen.getByPlaceholderText('Enter coupon code'), 'save50')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await screen.findByText('SAVE50')

    await fillAddress(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    await waitFor(() =>
      expect(placeOrder).toHaveBeenCalledWith(
        expect.objectContaining({ couponCode: 'SAVE50' }),
      ),
    )
  })

  it.each([
    ['expired', 'This coupon has expired.'],
    ['minimum_not_met', "Your order doesn't meet this coupon's minimum order value."],
    ['limit_reached', 'This coupon has reached its usage limit.'],
    ['invalid', 'This coupon code is invalid.'],
  ])('explains a %s coupon rejection', async (reason, message) => {
    const user = userEvent.setup()
    validateCoupon.mockResolvedValue({ valid: false, reason })
    renderCheckout()

    await user.type(screen.getByPlaceholderText('Enter coupon code'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Apply' }))

    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByText('Coupon discount (NOPE)')).not.toBeInTheDocument()
  })

  it('removes an applied coupon and restores the full total', async () => {
    const user = userEvent.setup()
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 50 })
    renderCheckout()

    await user.type(screen.getByPlaceholderText('Enter coupon code'), 'save50')
    await user.click(screen.getByRole('button', { name: 'Apply' }))
    await screen.findByText('SAVE50')

    await user.click(screen.getByRole('button', { name: /Remove/ }))

    expect(screen.queryByText('Coupon discount (SAVE50)')).not.toBeInTheDocument()
    expect(screen.getAllByText('$200.00').length).toBeGreaterThan(0)
  })

  it('keeps Apply disabled until a code is typed', () => {
    renderCheckout()

    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled()
  })

  it('hides the wallet panel when the balance is zero', () => {
    renderCheckout({ wallet: walletValue(0) })

    expect(screen.queryByLabelText('Use my wallet balance')).not.toBeInTheDocument()
  })

  it('applies wallet credit, capped at the amount still owed', async () => {
    const user = userEvent.setup()
    placeOrder.mockResolvedValue({ id: 'o1' })
    renderCheckout({ wallet: walletValue(500) })

    await user.click(screen.getByLabelText('Use my wallet balance'))
    await user.click(screen.getByRole('button', { name: 'Use max' }))

    expect(screen.getByText('Wallet balance applied')).toBeInTheDocument()
    expect(screen.getByText('−$200.00')).toBeInTheDocument()

    await fillAddress(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    await waitFor(() =>
      expect(placeOrder).toHaveBeenCalledWith(expect.objectContaining({ walletAmount: 200 })),
    )
  })

  it('never lets a typed wallet amount exceed what is owed', async () => {
    const user = userEvent.setup()
    renderCheckout({ wallet: walletValue(500) })

    await user.click(screen.getByLabelText('Use my wallet balance'))
    await user.type(screen.getByPlaceholderText('Amount to use'), '450')

    expect(screen.getByText('−$200.00')).toBeInTheDocument()
  })

  it('reports a server-side failure without leaving the page', async () => {
    const user = userEvent.setup()
    placeOrder.mockRejectedValue({
      response: { data: { error: { code: 'CONFLICT', message: 'Only 1 left of Lamp' } } },
    })
    renderCheckout()

    await fillAddress(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 left of Lamp')
    expect(screen.queryByText('Order Detail')).not.toBeInTheDocument()
  })

  it('maps a server field error back onto the address form', async () => {
    const user = userEvent.setup()
    placeOrder.mockRejectedValue({
      response: {
        data: {
          error: {
            code: 'VALIDATION_ERROR',
            message: 'Postal code is not deliverable',
            field: 'shippingAddress.postalCode',
          },
        },
      },
    })
    renderCheckout()

    await fillAddress(user)
    await user.click(screen.getByRole('button', { name: /Place order/ }))

    expect(await screen.findByText('Postal code is not deliverable')).toBeInTheDocument()
  })

  it('refuses to submit while the cart holds unavailable items', async () => {
    renderCheckout({
      cart: cartValue({ items: [{ ...LINE, exceedsStock: true, stock: 1 }] }),
    })

    expect(screen.getByRole('button', { name: /Place order/ })).toBeDisabled()
    expect(screen.getByText(/out of stock or unavailable/)).toBeInTheDocument()
  })
})
