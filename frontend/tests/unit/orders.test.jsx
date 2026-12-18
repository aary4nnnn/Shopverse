/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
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

import { cancelOrder, fetchMyOrders, fetchOrder } from '../../src/services/orderApi'
import { ToastContext } from '../../src/context/ToastContext'
import { OrderHistoryPage } from '../../src/pages/OrderHistoryPage'
import { OrderDetailPage } from '../../src/pages/OrderDetailPage'

const toast = {
  toasts: [],
  dismiss: vi.fn(),
  notify: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
}

const ORDER_SUMMARY = {
  id: '64b7e2f1a9c4d5e6f7081234',
  status: 'Placed',
  placedAt: '2026-02-01T10:30:00.000Z',
  total: 378,
  totalQuantity: 2,
  items: [
    { productId: 'p1', productName: 'Brass Arc Floor Lamp', imageUrl: '', quantity: 2 },
  ],
}

const ORDER_DETAIL = {
  ...ORDER_SUMMARY,
  paymentMethod: 'card',
  subtotal: 378,
  discountAmount: 0,
  walletAmountApplied: 0,
  cashbackAmount: 37.8,
  isCancellable: true,
  shippingAddress: {
    fullName: 'Ada Lovelace',
    street: '12 Analytical Way',
    city: 'London',
    state: 'Greater London',
    postalCode: 'E1 6AN',
  },
  items: [
    {
      productId: 'p1',
      productName: 'Brass Arc Floor Lamp',
      imageUrl: '',
      quantity: 2,
      unitPrice: 189,
      lineSubtotal: 378,
    },
  ],
}

function renderHistory() {
  return render(
    <ToastContext.Provider value={toast}>
      <MemoryRouter>
        <OrderHistoryPage />
      </MemoryRouter>
    </ToastContext.Provider>,
  )
}

function renderDetail(state) {
  return render(
    <ToastContext.Provider value={toast}>
      <MemoryRouter initialEntries={[{ pathname: '/orders/o1', state }]}>
        <Routes>
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/orders" element={<div>Orders List</div>} />
        </Routes>
      </MemoryRouter>
    </ToastContext.Provider>,
  )
}

function listPage(data, overrides = {}) {
  return { data, page: 1, pageSize: 8, total: data.length, ...overrides }
}

describe('OrderHistoryPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('lists the signed-in customer orders with totals and status', async () => {
    fetchMyOrders.mockResolvedValue(listPage([ORDER_SUMMARY]))

    renderHistory()

    expect(await screen.findByText('#F7081234')).toBeInTheDocument()
    expect(screen.getByText('$378.00')).toBeInTheDocument()
    // "Confirmed" is also a filter chip, so assert the badge inside the card.
    const card = screen.getByText('#F7081234').closest('li')
    expect(within(card).getByText('Confirmed')).toBeInTheDocument()
    expect(screen.getByText('2 items')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Track order/ })).toHaveAttribute(
      'href',
      `/orders/${ORDER_SUMMARY.id}`,
    )
  })

  it('requests the first page with no status filter by default', async () => {
    fetchMyOrders.mockResolvedValue(listPage([ORDER_SUMMARY]))

    renderHistory()
    await screen.findByText('#F7081234')

    expect(fetchMyOrders).toHaveBeenCalledWith({ page: 1, pageSize: 8, status: undefined })
  })

  it('filters by status when a chip is chosen', async () => {
    const user = userEvent.setup()
    fetchMyOrders.mockResolvedValue(listPage([ORDER_SUMMARY]))

    renderHistory()
    await screen.findByText('#F7081234')

    await user.click(screen.getByRole('button', { name: 'Delivered' }))

    await waitFor(() =>
      expect(fetchMyOrders).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 8,
        status: 'Delivered',
      }),
    )
  })

  it('shows a tailored empty state for an unmatched filter', async () => {
    const user = userEvent.setup()
    fetchMyOrders.mockResolvedValue(listPage([]))

    renderHistory()

    expect(await screen.findByRole('heading', { name: 'No orders yet' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Shipped' }))

    expect(
      await screen.findByRole('heading', { name: 'Nothing with this status' }),
    ).toBeInTheDocument()
  })

  it('paginates to the next page', async () => {
    const user = userEvent.setup()
    fetchMyOrders.mockResolvedValue(listPage([ORDER_SUMMARY], { total: 20 }))

    renderHistory()
    await screen.findByText('#F7081234')

    await user.click(screen.getByRole('button', { name: 'Next' }))

    await waitFor(() =>
      expect(fetchMyOrders).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })),
    )
  })

  it('hides pagination for a single page of results', async () => {
    fetchMyOrders.mockResolvedValue(listPage([ORDER_SUMMARY]))

    renderHistory()
    await screen.findByText('#F7081234')

    expect(screen.queryByRole('button', { name: 'Next' })).not.toBeInTheDocument()
  })

  it('reports a failed request', async () => {
    fetchMyOrders.mockRejectedValue({
      response: { data: { error: { message: 'Orders are unavailable' } } },
    })

    renderHistory()

    expect(await screen.findByRole('alert')).toHaveTextContent('Orders are unavailable')
  })
})

describe('OrderDetailPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('renders the immutable order snapshot', async () => {
    fetchOrder.mockResolvedValue(ORDER_DETAIL)

    renderDetail()

    expect(await screen.findByRole('heading', { name: /Order #F7081234/ })).toBeInTheDocument()
    expect(screen.getByText('2 × $189.00')).toBeInTheDocument()
    expect(screen.getByText('Total paid')).toBeInTheDocument()
    expect(screen.getByText('Ada Lovelace')).toBeInTheDocument()
    expect(screen.getByText('Card')).toBeInTheDocument()
    expect(fetchOrder).toHaveBeenCalledWith('o1')
  })

  it('confirms a freshly placed order and reports the cashback earned', async () => {
    fetchOrder.mockResolvedValue(ORDER_DETAIL)

    renderDetail({ justPlaced: true })

    expect(await screen.findByText('Thank you — your order is in.')).toBeInTheDocument()
    expect(screen.getByText(/You will earn \$37\.80 cashback/)).toBeInTheDocument()
  })

  it('does not show the confirmation banner on a later visit', async () => {
    fetchOrder.mockResolvedValue(ORDER_DETAIL)

    renderDetail()

    await screen.findByRole('heading', { name: /Order #F7081234/ })
    expect(screen.queryByText('Thank you — your order is in.')).not.toBeInTheDocument()
  })

  it('cancels only after an explicit confirmation step', async () => {
    const user = userEvent.setup()
    fetchOrder.mockResolvedValue(ORDER_DETAIL)
    cancelOrder.mockResolvedValue({ ...ORDER_DETAIL, status: 'Cancelled' })

    renderDetail()

    await user.click(await screen.findByRole('button', { name: /Cancel order/ }))
    expect(cancelOrder).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: /Confirm/ }))
    await waitFor(() => expect(cancelOrder).toHaveBeenCalledWith('o1'))
  })

  it('lets the shopper back out of cancelling', async () => {
    const user = userEvent.setup()
    fetchOrder.mockResolvedValue(ORDER_DETAIL)

    renderDetail()

    await user.click(await screen.findByRole('button', { name: /Cancel order/ }))
    await user.click(screen.getByRole('button', { name: 'Keep order' }))

    expect(screen.getByRole('button', { name: /Cancel order/ })).toBeInTheDocument()
    expect(cancelOrder).not.toHaveBeenCalled()
  })

  it('surfaces a refused cancellation', async () => {
    const user = userEvent.setup()
    fetchOrder.mockResolvedValue(ORDER_DETAIL)
    cancelOrder.mockRejectedValue({
      response: { data: { error: { message: 'Order has already shipped' } } },
    })

    renderDetail()

    await user.click(await screen.findByRole('button', { name: /Cancel order/ }))
    await user.click(screen.getByRole('button', { name: /Confirm/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Order has already shipped')
  })

  it('hides the cancel panel once the order is no longer cancellable', async () => {
    fetchOrder.mockResolvedValue({ ...ORDER_DETAIL, status: 'Shipped', isCancellable: false })

    renderDetail()

    await screen.findByRole('heading', { name: /Order #F7081234/ })
    expect(screen.queryByRole('button', { name: /Cancel order/ })).not.toBeInTheDocument()
  })

  it('shows an unavailable state for an order that is not the customer’s', async () => {
    fetchOrder.mockRejectedValue({
      response: { status: 404, data: { error: { message: 'Order not found' } } },
    })

    renderDetail()

    expect(await screen.findByRole('heading', { name: 'Order unavailable' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Back to my orders/ })).toHaveAttribute(
      'href',
      '/orders',
    )
  })

  it('shows applied discounts and wallet credit when present', async () => {
    fetchOrder.mockResolvedValue({
      ...ORDER_DETAIL,
      discountAmount: 50,
      walletAmountApplied: 28,
      total: 300,
    })

    renderDetail()

    expect(await screen.findByText('Discount')).toBeInTheDocument()
    expect(screen.getByText('Wallet balance applied')).toBeInTheDocument()
    expect(screen.getByText('−$50.00')).toBeInTheDocument()
    expect(screen.getByText('−$28.00')).toBeInTheDocument()
  })
})
