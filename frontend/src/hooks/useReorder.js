import { useContext, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { CartContext } from '../context/CartContext'
import { addCartItem, fetchCart } from '../services/cartApi'
import { parseApiError } from '../utilities/apiError'
import { useToast } from './useToast'

/**
 * Re-adds an order's items to the live cart in one action.
 * Lines that fail stock/availability checks are skipped and reported.
 */
export function useReorder() {
  const navigate = useNavigate()
  const toast = useToast()
  const cart = useContext(CartContext)
  const [isReordering, setIsReordering] = useState(false)

  async function addItem(productId, quantity) {
    if (cart) {
      return cart.addItem(productId, quantity)
    }

    try {
      await addCartItem(productId, quantity)
      return { ok: true }
    } catch (requestError) {
      return {
        ok: false,
        error: parseApiError(requestError, 'We could not add this item.').message,
      }
    }
  }

  async function refresh() {
    if (cart) {
      await cart.refresh()
      return
    }

    await fetchCart().catch(() => {})
  }

  async function reorder(order, { goToCart = true } = {}) {
    if (!order || !Array.isArray(order.items) || order.items.length === 0) {
      return { ok: false, addedCount: 0, failedCount: 0 }
    }

    if (isReordering) {
      return { ok: false, addedCount: 0, failedCount: 0 }
    }

    setIsReordering(true)

    let addedCount = 0
    let failedCount = 0
    let firstError = null

    try {
      for (const item of order.items) {
        const result = await addItem(item.productId, item.quantity)
        if (result.ok) {
          addedCount += 1
        } else {
          failedCount += 1
          if (!firstError) firstError = result.error
        }
      }

      await refresh()

      if (addedCount > 0) {
        const detail =
          failedCount > 0
            ? `Added ${addedCount} item type${addedCount === 1 ? '' : 's'}. ${failedCount} could not be added due to stock or availability changes.`
            : `Added ${addedCount} item type${addedCount === 1 ? '' : 's'} to your cart.`

        toast.success('Reorder ready', detail)

        if (goToCart) {
          navigate('/cart')
        }

        return { ok: true, addedCount, failedCount }
      }

      toast.error('Reorder failed', firstError || 'No items could be added to your cart.')
      return { ok: false, addedCount: 0, failedCount }
    } finally {
      setIsReordering(false)
    }
  }

  return { reorder, isReordering }
}
