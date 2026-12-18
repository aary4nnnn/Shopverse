import apiClient from './apiClient'

/** Customer wallet calls (contracts/api.md, Wallet table). */

export async function fetchWallet() {
  const { data } = await apiClient.get('/wallet')
  return data
}
