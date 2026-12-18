import apiClient from './apiClient'

/** Customer order calls (contracts/api.md, Orders table). */

export async function placeOrder(payload) {
  const { data } = await apiClient.post('/orders', payload)
  return data
}

export async function fetchMyOrders(params = {}) {
  const { data } = await apiClient.get('/orders', { params })
  return data
}

export async function fetchOrder(id) {
  const { data } = await apiClient.get(`/orders/${id}`)
  return data
}

export async function cancelOrder(id) {
  const { data } = await apiClient.post(`/orders/${id}/cancel`)
  return data
}

/** Merchant fulfilment calls (contracts/api.md, Orders table). */

export async function fetchMerchantOrders(params = {}) {
  const { data } = await apiClient.get('/orders/merchant', { params })
  return data
}

export async function updateOrderStatus(id, status) {
  const { data } = await apiClient.patch(`/orders/${id}/status`, { status })
  return data
}
