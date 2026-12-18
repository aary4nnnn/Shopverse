import apiClient from './apiClient'

/** Search discovery calls — public, no auth required. */

export async function fetchSuggestions(keyword, limit = 8) {
  const { data } = await apiClient.get('/search/suggestions', { params: { keyword, limit } })
  return data
}

export async function fetchTrendingSearches(limit = 8) {
  const { data } = await apiClient.get('/search/trending', { params: { limit } })
  return data
}

export async function fetchSearchAlternatives(keyword, limit = 6) {
  const { data } = await apiClient.get('/search/alternatives', { params: { keyword, limit } })
  return data
}

/** Fire-and-forget: a failed analytics write must never block the shopper. */
export async function recordSearch(term) {
  try {
    const { data } = await apiClient.post('/search/record', { term })
    return data
  } catch {
    return null
  }
}
