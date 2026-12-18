/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../src/services/apiClient', () => {
  const client = {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  }
  return { default: client, AUTH_STORAGE_KEY: 'shopverse.auth' }
})

import apiClient from '../../src/services/apiClient'
import * as productApi from '../../src/services/productApi'
import * as cartApi from '../../src/services/cartApi'
import * as orderApi from '../../src/services/orderApi'
import * as authApi from '../../src/services/authApi'
import { CartProvider } from '../../src/context/CartContext'
import { AuthContext } from '../../src/context/AuthContext'
import { useCart } from '../../src/hooks/useCart'

function ok(data) {
  return { data }
}

describe('productApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('requests the public catalogue with its query params', async () => {
    apiClient.get.mockResolvedValue(ok({ data: [], total: 0 }))

    await productApi.fetchProducts({ page: 2, limit: 12, keyword: 'lamp' })

    expect(apiClient.get).toHaveBeenCalledWith('/products', {
      params: { page: 2, limit: 12, keyword: 'lamp' },
    })
  })

  it('requests one product by id and unwraps the payload', async () => {
    apiClient.get.mockResolvedValue(ok({ id: 'p1', name: 'Lamp' }))

    await expect(productApi.fetchProduct('p1')).resolves.toEqual({ id: 'p1', name: 'Lamp' })
    expect(apiClient.get).toHaveBeenCalledWith('/products/p1')
  })

  it('propagates a failed catalogue request to the caller', async () => {
    apiClient.get.mockRejectedValue(new Error('Network down'))

    await expect(productApi.fetchProducts()).rejects.toThrow('Network down')
  })

  it('uses the merchant-scoped endpoints for owned products', async () => {
    apiClient.get.mockResolvedValue(ok({ data: [] }))
    apiClient.post.mockResolvedValue(ok({ id: 'p9' }))
    apiClient.patch.mockResolvedValue(ok({ id: 'p9' }))
    apiClient.delete.mockResolvedValue(ok({ id: 'p9' }))

    await productApi.fetchMyProducts({ page: 1 })
    await productApi.createProduct({ name: 'New' })
    await productApi.updateProduct('p9', { price: 5 })
    await productApi.archiveProduct('p9')
    await productApi.restoreProduct('p9')

    expect(apiClient.get).toHaveBeenCalledWith('/products/mine', { params: { page: 1 } })
    expect(apiClient.post).toHaveBeenCalledWith('/products', { name: 'New' })
    expect(apiClient.patch).toHaveBeenCalledWith('/products/p9', { price: 5 })
    expect(apiClient.delete).toHaveBeenCalledWith('/products/p9')
    expect(apiClient.post).toHaveBeenCalledWith('/products/p9/restore')
  })
})

describe('cartApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('maps every cart action onto its documented endpoint', async () => {
    apiClient.get.mockResolvedValue(ok({ items: [] }))
    apiClient.post.mockResolvedValue(ok({ items: [] }))
    apiClient.patch.mockResolvedValue(ok({ items: [] }))
    apiClient.delete.mockResolvedValue(ok({ items: [] }))

    await cartApi.fetchCart()
    await cartApi.addCartItem('p1', 3)
    await cartApi.updateCartItem('p1', 5)
    await cartApi.removeCartItem('p1')
    await cartApi.clearCart()

    expect(apiClient.get).toHaveBeenCalledWith('/cart')
    expect(apiClient.post).toHaveBeenCalledWith('/cart/items', { productId: 'p1', quantity: 3 })
    expect(apiClient.patch).toHaveBeenCalledWith('/cart/items/p1', { quantity: 5 })
    expect(apiClient.delete).toHaveBeenCalledWith('/cart/items/p1')
    expect(apiClient.delete).toHaveBeenCalledWith('/cart')
  })

  it('defaults an add to a single unit', async () => {
    apiClient.post.mockResolvedValue(ok({ items: [] }))

    await cartApi.addCartItem('p1')

    expect(apiClient.post).toHaveBeenCalledWith('/cart/items', { productId: 'p1', quantity: 1 })
  })
})

describe('orderApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('posts the checkout payload and reads back the created order', async () => {
    apiClient.post.mockResolvedValue(ok({ id: 'o1', status: 'Placed' }))

    const payload = { shippingAddress: {}, paymentMethod: 'card' }
    await expect(orderApi.placeOrder(payload)).resolves.toEqual({ id: 'o1', status: 'Placed' })
    expect(apiClient.post).toHaveBeenCalledWith('/orders', payload)
  })

  it('covers list, detail, cancel and merchant endpoints', async () => {
    apiClient.get.mockResolvedValue(ok({ data: [] }))
    apiClient.post.mockResolvedValue(ok({ id: 'o1' }))
    apiClient.patch.mockResolvedValue(ok({ id: 'o1' }))

    await orderApi.fetchMyOrders({ page: 1 })
    await orderApi.fetchOrder('o1')
    await orderApi.cancelOrder('o1')
    await orderApi.fetchMerchantOrders({ status: 'Placed' })
    await orderApi.updateOrderStatus('o1', 'Shipped')

    expect(apiClient.get).toHaveBeenCalledWith('/orders', { params: { page: 1 } })
    expect(apiClient.get).toHaveBeenCalledWith('/orders/o1')
    expect(apiClient.post).toHaveBeenCalledWith('/orders/o1/cancel')
    expect(apiClient.get).toHaveBeenCalledWith('/orders/merchant', {
      params: { status: 'Placed' },
    })
    expect(apiClient.patch).toHaveBeenCalledWith('/orders/o1/status', { status: 'Shipped' })
  })

  it('bubbles up a 409 conflict so the UI can explain it', async () => {
    const conflict = {
      response: { status: 409, data: { error: { code: 'CONFLICT', message: 'No stock' } } },
    }
    apiClient.post.mockRejectedValue(conflict)

    await expect(orderApi.placeOrder({})).rejects.toBe(conflict)
  })
})

describe('authApi', () => {
  beforeEach(() => vi.clearAllMocks())

  it('calls the documented auth endpoints', async () => {
    apiClient.get.mockResolvedValue(ok([]))
    apiClient.post.mockResolvedValue(ok({ token: 't', user: {} }))

    await authApi.fetchSecurityQuestions()
    await authApi.registerUser({ email: 'a@b.c' })
    await authApi.loginUser({ email: 'a@b.c', password: 'x' })
    await authApi.fetchCurrentUser()
    await authApi.logoutUser()

    expect(apiClient.get).toHaveBeenCalledWith('/auth/security-questions')
    expect(apiClient.post).toHaveBeenCalledWith('/auth/register', { email: 'a@b.c' })
    expect(apiClient.post).toHaveBeenCalledWith('/auth/login', {
      email: 'a@b.c',
      password: 'x',
    })
    expect(apiClient.get).toHaveBeenCalledWith('/auth/me')
    expect(apiClient.post).toHaveBeenCalledWith('/auth/logout')
  })
})

/** Probe component that surfaces the cart context for assertions. */
function CartProbe() {
  const cart = useCart()

  return (
    <div>
      <p data-testid="status">{cart.isLoading ? 'loading' : 'ready'}</p>
      <p data-testid="count">{cart.itemCount}</p>
      <p data-testid="total">{cart.total}</p>
      <p data-testid="error">{cart.error ?? ''}</p>
      <button type="button" onClick={() => cart.addItem('p1', 1)}>
        Add
      </button>
    </div>
  )
}

function renderCartProvider(user) {
  return render(
    <AuthContext.Provider value={{ user, isLoading: false }}>
      <MemoryRouter>
        <CartProvider>
          <CartProbe />
        </CartProvider>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('CartContext API integration', () => {
  afterEach(cleanup)

  beforeEach(() => vi.clearAllMocks())

  it('loads the server cart for a signed-in customer', async () => {
    apiClient.get.mockResolvedValue(
      ok({ items: [{ productId: 'p1' }], itemCount: 1, totalQuantity: 2, total: 378 }),
    )

    renderCartProvider({ id: 'c1', role: 'customer' })

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('count')).toHaveTextContent('1')
    expect(screen.getByTestId('total')).toHaveTextContent('378')
    expect(apiClient.get).toHaveBeenCalledWith('/cart')
  })

  it('never calls the cart API for merchants or anonymous visitors', async () => {
    renderCartProvider({ id: 'm1', role: 'merchant' })

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('count')).toHaveTextContent('0')
    expect(apiClient.get).not.toHaveBeenCalled()

    cleanup()
    renderCartProvider(null)

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(apiClient.get).not.toHaveBeenCalled()
  })

  it('exposes a readable message when the cart request fails', async () => {
    apiClient.get.mockRejectedValue({
      response: { data: { error: { message: 'Cart service offline' } } },
    })

    renderCartProvider({ id: 'c1', role: 'customer' })

    await waitFor(() =>
      expect(screen.getByTestId('error')).toHaveTextContent('Cart service offline'),
    )
    expect(screen.getByTestId('count')).toHaveTextContent('0')
  })

  it('normalises a malformed cart payload instead of crashing', async () => {
    apiClient.get.mockResolvedValue(ok({ items: 'oops', total: 'NaN' }))

    renderCartProvider({ id: 'c1', role: 'customer' })

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('ready'))
    expect(screen.getByTestId('count')).toHaveTextContent('0')
    expect(screen.getByTestId('total')).toHaveTextContent('0')
  })
})
