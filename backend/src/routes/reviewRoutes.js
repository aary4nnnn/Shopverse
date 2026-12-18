const express = require('express')

const reviewController = require('../controllers/reviewController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

// `mergeParams` so `:productId` from the parent mount (`/api/products/:productId/reviews`)
// is visible on `req.params` here.
const router = express.Router({ mergeParams: true })

const customerOnly = [authenticate, authorize('customer')]

router.get('/', reviewController.listReviews)
router.post('/', customerOnly, reviewController.createReview)
router.patch('/:reviewId', customerOnly, reviewController.updateReview)
router.delete('/:reviewId', customerOnly, reviewController.deleteReview)

module.exports = router
