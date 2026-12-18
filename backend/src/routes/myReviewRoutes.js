const express = require('express')

const reviewController = require('../controllers/reviewController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

// `GET /api/reviews/mine` — the signed-in customer's own reviews (profile page).
const router = express.Router()

router.get('/', authenticate, authorize('customer'), reviewController.listMyReviews)

module.exports = router
