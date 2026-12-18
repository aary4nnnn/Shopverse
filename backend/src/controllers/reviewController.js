const asyncHandler = require('../utilities/asyncHandler')
const reviewService = require('../services/reviewService')

/** Review handlers nested under a product (User Story 7, contracts/api.md Reviews table). */

const listReviews = asyncHandler(async (req, res) => {
  const result = await reviewService.list(req.params.productId)
  res.status(200).json(result)
})

const createReview = asyncHandler(async (req, res) => {
  const review = await reviewService.create(req.params.productId, req.user.id, req.body)
  res.status(201).json(review)
})

const updateReview = asyncHandler(async (req, res) => {
  const review = await reviewService.update(req.params.reviewId, req.user.id, req.body)
  res.status(200).json(review)
})

const deleteReview = asyncHandler(async (req, res) => {
  const result = await reviewService.remove(req.params.reviewId, req.user.id)
  res.status(200).json(result)
})

const listMyReviews = asyncHandler(async (req, res) => {
  const result = await reviewService.listForCustomer(req.user.id, req.query)
  res.status(200).json(result)
})

module.exports = {
  listReviews,
  createReview,
  updateReview,
  deleteReview,
  listMyReviews,
}
