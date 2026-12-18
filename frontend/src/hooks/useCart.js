import { useContext } from 'react'
import { CartContext } from '../context/CartContext'

/**
 * Reads the server-synced cart state and actions from `CartContext`
 * (add/update/remove/clear, FR-028–FR-032). Must be used within a
 * `<CartProvider>`.
 */
export function useCart() {
  const context = useContext(CartContext)

  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }

  return context
}
