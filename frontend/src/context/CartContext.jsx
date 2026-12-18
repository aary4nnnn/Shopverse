import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import {
  addCartItem,
  clearCart as clearCartRequest,
  fetchCart,
  removeCartItem,
  updateCartItem,
} from '../services/cartApi'
import { parseApiError } from '../utilities/apiError'

// eslint-disable-next-line react-refresh/only-export-components
export const CartContext = createContext(null)

const EMPTY_CART = {
  items: [],
  itemCount: 0,
  totalQuantity: 0,
  total: 0,
  hasUnavailableItems: false,
}

/** Key used in the pending set for whole-cart operations (load, clear). */
const CART_SCOPE = '__cart__'

function normalizeCart(data) {
  if (!data) return EMPTY_CART

  return {
    items: Array.isArray(data.items) ? data.items : [],
    itemCount: Number(data.itemCount) || 0,
    totalQuantity: Number(data.totalQuantity) || 0,
    total: Number(data.total) || 0,
    hasUnavailableItems: Boolean(data.hasUnavailableItems),
  }
}

/**
 * Holds the customer's server-persisted cart (FR-028) and exposes
 * add/update/remove/clear actions against `/api/cart`. The cart is a
 * customer-only resource, so merchants and signed-out visitors keep an
 * empty client-side cart and never call the API.
 */
export function CartProvider({ children }) {
  const { user, isLoading: isAuthLoading } = useAuth()
  const isCustomer = user?.role === 'customer'
  const customerId = isCustomer ? user.id : null

  // `ownerId` records which customer the cached cart belongs to, so a
  // different (or signed-out) user never sees the previous shopper's lines.
  const [loaded, setLoaded] = useState({ ownerId: undefined, cart: EMPTY_CART })
  const [error, setError] = useState(null)
  const [pendingIds, setPendingIds] = useState([])

  useEffect(() => {
    if (isAuthLoading) return undefined

    let cancelled = false

    async function load() {
      if (!isCustomer) {
        setLoaded({ ownerId: null, cart: EMPTY_CART })
        return
      }

      try {
        const data = await fetchCart()
        if (!cancelled) setLoaded({ ownerId: customerId, cart: normalizeCart(data) })
      } catch (requestError) {
        if (cancelled) return
        setError(parseApiError(requestError, 'We could not load your cart.').message)
        setLoaded({ ownerId: customerId, cart: EMPTY_CART })
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [isAuthLoading, isCustomer, customerId])

  const withPending = useCallback(
    async (scope, action) => {
      setPendingIds((ids) => [...ids, scope])
      setError(null)

      try {
        const cart = normalizeCart(await action())
        setLoaded({ ownerId: customerId, cart })
        return { ok: true, cart }
      } catch (requestError) {
        const parsed = parseApiError(
          requestError,
          'We could not update your cart. Please try again.',
        )
        setError(parsed.message)
        return { ok: false, error: parsed.message, code: parsed.code }
      } finally {
        setPendingIds((ids) => {
          const next = [...ids]
          const index = next.indexOf(scope)
          if (index >= 0) next.splice(index, 1)
          return next
        })
      }
    },
    [customerId],
  )

  const refresh = useCallback(() => {
    if (!isCustomer) return Promise.resolve({ ok: true, cart: EMPTY_CART })
    return withPending(CART_SCOPE, fetchCart)
  }, [isCustomer, withPending])

  const addItem = useCallback(
    (productId, quantity = 1) => withPending(productId, () => addCartItem(productId, quantity)),
    [withPending],
  )

  const updateItem = useCallback(
    (productId, quantity) => withPending(productId, () => updateCartItem(productId, quantity)),
    [withPending],
  )

  const removeItem = useCallback(
    (productId) => withPending(productId, () => removeCartItem(productId)),
    [withPending],
  )

  const clear = useCallback(() => withPending(CART_SCOPE, clearCartRequest), [withPending])

  const clearError = useCallback(() => setError(null), [])

  const isCurrent = loaded.ownerId === customerId
  const cart = isCurrent ? loaded.cart : EMPTY_CART

  const value = useMemo(
    () => ({
      cart,
      items: cart.items,
      total: cart.total,
      itemCount: cart.itemCount,
      totalQuantity: cart.totalQuantity,
      hasUnavailableItems: cart.hasUnavailableItems,
      isLoading: isAuthLoading || !isCurrent,
      isBusy: pendingIds.length > 0,
      isPending: (productId) => pendingIds.includes(productId ?? CART_SCOPE),
      error,
      clearError,
      refresh,
      addItem,
      updateItem,
      removeItem,
      clear,
    }),
    [
      cart,
      isAuthLoading,
      isCurrent,
      pendingIds,
      error,
      clearError,
      refresh,
      addItem,
      updateItem,
      removeItem,
      clear,
    ],
  )

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}
