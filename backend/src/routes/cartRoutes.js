const express = require('express')

const cartController = require('../controllers/cartController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

// The cart belongs to shoppers only — merchants get a 403 (FR-013, FR-016).
const customerOnly = [authenticate, authorize('customer')]

router.get('/', customerOnly, cartController.getCart)
router.post('/items', customerOnly, cartController.addCartItem)
router.patch('/items/:productId', customerOnly, cartController.updateCartItem)
router.delete('/items/:productId', customerOnly, cartController.removeCartItem)
router.delete('/', customerOnly, cartController.clearCart)

module.exports = router
