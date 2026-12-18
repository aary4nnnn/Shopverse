import apiClient from './apiClient'

/** Saved address book for the signed-in user. */

export async function fetchAddresses() {
  const { data } = await apiClient.get('/addresses')
  return data
}

export async function createAddress(payload) {
  const { data } = await apiClient.post('/addresses', payload)
  return data
}

export async function updateAddress(id, payload) {
  const { data } = await apiClient.patch(`/addresses/${id}`, payload)
  return data
}

export async function setDefaultAddress(id) {
  const { data } = await apiClient.post(`/addresses/${id}/default`)
  return data
}

export async function deleteAddress(id) {
  const { data } = await apiClient.delete(`/addresses/${id}`)
  return data
}
