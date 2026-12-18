import apiClient from './apiClient'

/** Merchant-owned coupon calls (contracts/api.md, Coupons table). */

export async function fetchMyCoupons(params = {}) {
  const { data } = await apiClient.get('/coupons/mine', { params })
  return data
}

export async function fetchMyCoupon(id) {
  const { data } = await apiClient.get(`/coupons/${id}`)
  return data
}

export async function createCoupon(payload) {
  const { data } = await apiClient.post('/coupons', payload)
  return data
}

export async function updateCoupon(id, payload) {
  const { data } = await apiClient.patch(`/coupons/${id}`, payload)
  return data
}

export async function deleteCoupon(id) {
  const { data } = await apiClient.delete(`/coupons/${id}`)
  return data
}

/** Customer-facing check against the current cart (rejection is a 200, not an error). */
export async function validateCoupon(code) {
  const { data } = await apiClient.post('/coupons/validate', { code })
  return data
}

/**
 * Visible, currently-applicable coupons for the signed-in customer's cart.
 * Hidden coupons are excluded server-side and never reach the client.
 */
export async function fetchAvailableCoupons() {
  const { data } = await apiClient.get('/coupons/available')
  return data
}
