import apiClient from './apiClient'

/** Review endpoint calls nested under a product (User Story 7, contracts/api.md Reviews table). */

export async function fetchReviews(productId) {
  const { data } = await apiClient.get(`/products/${productId}/reviews`)
  return data
}

export async function createReview(productId, { rating, comment }) {
  const { data } = await apiClient.post(`/products/${productId}/reviews`, { rating, comment })
  return data
}

export async function updateReview(productId, reviewId, { rating, comment }) {
  const { data } = await apiClient.patch(`/products/${productId}/reviews/${reviewId}`, {
    rating,
    comment,
  })
  return data
}

export async function deleteReview(productId, reviewId) {
  const { data } = await apiClient.delete(`/products/${productId}/reviews/${reviewId}`)
  return data
}

/** The signed-in customer's own reviews (profile page "My reviews" tab). */
export async function fetchMyReviews(params = {}) {
  const { data } = await apiClient.get('/reviews/mine', { params })
  return data
}
