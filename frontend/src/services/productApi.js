import apiClient from './apiClient'

/** Public catalogue calls — no auth required (User Story 3, contracts/api.md). */

export async function fetchProducts(params = {}) {
  const { data } = await apiClient.get('/products', { params })
  return data
}

export async function fetchProduct(id) {
  const { data } = await apiClient.get(`/products/${id}`)
  return data
}

/** Merchant-owned product calls (contracts/api.md, Products table). */

export async function fetchMyProducts(params = {}) {
  const { data } = await apiClient.get('/products/mine', { params })
  return data
}

export async function fetchMyProduct(id) {
  const { data } = await apiClient.get(`/products/mine/${id}`)
  return data
}

export async function createProduct(payload) {
  const { data } = await apiClient.post('/products', payload)
  return data
}

export async function updateProduct(id, payload) {
  const { data } = await apiClient.patch(`/products/${id}`, payload)
  return data
}

export async function archiveProduct(id) {
  const { data } = await apiClient.delete(`/products/${id}`)
  return data
}

export async function restoreProduct(id) {
  const { data } = await apiClient.post(`/products/${id}/restore`)
  return data
}
