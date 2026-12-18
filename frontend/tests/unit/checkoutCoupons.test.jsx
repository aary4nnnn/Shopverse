/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../src/services/couponApi', () => ({
  fetchAvailableCoupons: vi.fn(),
  validateCoupon: vi.fn(),
}))

vi.mock('../../src/services/orderApi', () => ({
  placeOrder: vi.fn(),
}))

const cartState = {
  cart: {
    items: [
      {
        productId: 'p1',
        name: 'Rose Gold Earrings',
        price: 100,
        quantity: 2,
        lineSubtotal: 200,
        imageUrl: '',
      },
    ],
    total: 200,
    totalQuantity: 2,
  },
  isLoading: false,
  hasUnavailableItems: false,
  refresh: vi.fn(),
}

vi.mock('../../src/hooks/useCart', () => ({ useCart: () => cartState }))
vi.mock('../../src/hooks/useWallet', () => ({
  useWallet: () => ({ balance: 0, isLoading: false, refresh: vi.fn() }),
}))
vi.mock('../../src/hooks/useAddresses', () => ({
  useAddresses: () => ({
    addresses: [],
    isLoading: false,
    error: null,
    refresh: vi.fn(),
    save: vi.fn(),
    remove: vi.fn(),
    makeDefault: vi.fn(),
  }),
}))
vi.mock('../../src/hooks/useToast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn() }),
}))

import { fetchAvailableCoupons, validateCoupon } from '../../src/services/couponApi'
import { CheckoutPage } from '../../src/pages/CheckoutPage'

const VISIBLE_COUPON = {
  id: 'co1',
  merchantId: 'm1',
  merchantName: 'Analytical Goods',
  code: 'SAVE10',
  discountType: 'percentage',
  discountValue: 10,
  minOrderValue: 150,
  perCustomerUsageLimit: 2,
  startsAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-12-31T00:00:00.000Z',
  discountAmount: 20,
}

function renderCheckout() {
  return render(
    <MemoryRouter initialEntries={['/checkout']}>
      <CheckoutPage />
    </MemoryRouter>,
  )
}

/** The available coupons list, scoped so assertions ignore the summary card. */
function availableSection() {
  return screen.getByRole('region', { name: /available coupons/i })
}

describe('CheckoutPage coupons', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fetchAvailableCoupons.mockResolvedValue({ data: [VISIBLE_COUPON] })
  })

  afterEach(() => {
    cleanup()
  })

  it('lists the visible coupons the server returned, with terms and saving', async () => {
    renderCheckout()

    const code = await within(availableSection()).findByText('SAVE10')
    const coupon = code.closest('li')

    expect(within(coupon).getByText('10% off')).toBeInTheDocument()
    expect(within(coupon).getByText(/Saves/)).toBeInTheDocument()
    expect(within(coupon).getByText(/Minimum order/)).toBeInTheDocument()
    expect(within(coupon).getByText(/Limit 2 uses per customer/)).toBeInTheDocument()
    expect(within(coupon).getByText(/Analytical Goods/)).toBeInTheDocument()
  })

  it('re-validates on the server before applying a listed coupon', async () => {
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 20 })
    renderCheckout()

    const apply = await screen.findByRole('button', { name: /apply coupon SAVE10/i })
    await userEvent.click(apply)

    await waitFor(() => expect(validateCoupon).toHaveBeenCalledWith('SAVE10'))
    expect(await screen.findByText(/Coupon discount \(SAVE10\)/)).toBeInTheDocument()
  })

  it('recalculates the total when a coupon is applied and removed', async () => {
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 20 })
    renderCheckout()

    expect(screen.getByText('Total').nextSibling).toHaveTextContent('200')

    await userEvent.click(await screen.findByRole('button', { name: /apply coupon SAVE10/i }))
    await waitFor(() => expect(screen.getByText('Total').nextSibling).toHaveTextContent('180'))

    await userEvent.click(screen.getByRole('button', { name: /remove/i }))
    await waitFor(() => expect(screen.getByText('Total').nextSibling).toHaveTextContent('200'))
  })

  it('accepts a hidden coupon typed in manually', async () => {
    fetchAvailableCoupons.mockResolvedValue({ data: [] })
    validateCoupon.mockResolvedValue({ valid: true, merchantId: 'm1', discountAmount: 50 })
    renderCheckout()

    await userEvent.type(await screen.findByLabelText(/coupon code/i), 'SECRET50')
    await userEvent.click(screen.getByRole('button', { name: 'Apply' }))

    await waitFor(() => expect(validateCoupon).toHaveBeenCalledWith('SECRET50'))
    expect(await screen.findByText(/Coupon discount \(SECRET50\)/)).toBeInTheDocument()
  })

  it('surfaces the server rejection reason instead of applying a discount', async () => {
    validateCoupon.mockResolvedValue({ valid: false, reason: 'expired' })
    renderCheckout()

    await userEvent.click(await screen.findByRole('button', { name: /apply coupon SAVE10/i }))

    expect(await screen.findByText(/This coupon has expired\./)).toBeInTheDocument()
    expect(screen.queryByText(/Coupon discount/)).not.toBeInTheDocument()
  })

  it('tells the customer to enter a code when nothing is listed', async () => {
    fetchAvailableCoupons.mockResolvedValue({ data: [] })
    renderCheckout()

    expect(
      await screen.findByText(/No coupons are available for the items in your cart/i),
    ).toBeInTheDocument()
  })

  it('still allows manual entry when the available coupons request fails', async () => {
    fetchAvailableCoupons.mockRejectedValue(new Error('network'))
    renderCheckout()

    expect(
      await screen.findByText(/No coupons are available for the items in your cart/i),
    ).toBeInTheDocument()
    expect(screen.getByLabelText(/coupon code/i)).toBeInTheDocument()
  })
})
