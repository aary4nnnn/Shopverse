import apiClient from './apiClient'

/** Customer cart calls (User Story 4, contracts/api.md Cart table). */

export async function fetchCart() {
  const { data } = await apiClient.get('/cart')
  return data
}

export async function addCartItem(productId, quantity = 1) {
  const { data } = await apiClient.post('/cart/items', { productId, quantity })
  return data
}

export async function updateCartItem(productId, quantity) {
  const { data } = await apiClient.patch(`/cart/items/${productId}`, { quantity })
  return data
}

export async function removeCartItem(productId) {
  const { data } = await apiClient.delete(`/cart/items/${productId}`)
  return data
}

export async function clearCart() {
  const { data } = await apiClient.delete('/cart')
  return data
}
