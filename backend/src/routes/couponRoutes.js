const express = require('express')

const couponController = require('../controllers/couponController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

const merchantOnly = [authenticate, authorize('merchant')]
const customerOnly = [authenticate, authorize('customer')]

// `/mine` precedes `/:id` so it is never swallowed by the id param.
router.get('/mine', merchantOnly, couponController.listMyCoupons)
router.get('/available', customerOnly, couponController.listAvailableCoupons)
router.post('/validate', customerOnly, couponController.validateCoupon)
router.get('/:id', merchantOnly, couponController.getMyCoupon)
router.post('/', merchantOnly, couponController.createCoupon)
router.patch('/:id', merchantOnly, couponController.updateCoupon)
router.delete('/:id', merchantOnly, couponController.deleteCoupon)

module.exports = router
