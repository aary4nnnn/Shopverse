import apiClient from './apiClient'

export async function fetchAdminUsers(role) {
  const { data } = await apiClient.get('/admin/users', {
    params: role ? { role } : undefined,
  })
  return data.users
}

export async function banAdminUser(userId, reason) {
  const { data } = await apiClient.post(`/admin/users/${userId}/ban`, { reason })
  return data
}

export async function unbanAdminUser(userId) {
  const { data } = await apiClient.post(`/admin/users/${userId}/unban`)
  return data
}

export async function removeAdminMerchant(userId) {
  const { data } = await apiClient.delete(`/admin/users/${userId}`)
  return data
}

export async function fetchAdminProducts(params = {}) {
  const { data } = await apiClient.get('/admin/products', { params })
  return data.products
}

export async function fetchAdminUserDetail(userId) {
  const { data } = await apiClient.get(`/admin/users/${userId}`)
  return data
}
