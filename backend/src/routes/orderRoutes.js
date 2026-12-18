const express = require('express')

const orderController = require('../controllers/orderController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

// Placing, viewing and cancelling an order are customer-only (FR-013, FR-040).
const customerOnly = [authenticate, authorize('customer')]
const merchantOnly = [authenticate, authorize('merchant')]

// `/merchant` is declared before `/:id` so it is never swallowed by the id param.
router.get('/merchant', merchantOnly, orderController.listMerchantOrders)
router.patch('/:id/status', merchantOnly, orderController.updateOrderStatus)

router.post('/', customerOnly, orderController.placeOrder)
router.get('/', customerOnly, orderController.listMyOrders)
router.get('/:id', customerOnly, orderController.getOrder)
router.post('/:id/cancel', customerOnly, orderController.cancelOrder)

module.exports = router
