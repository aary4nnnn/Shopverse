const express = require('express')

const adminController = require('../controllers/adminController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

// Every admin route requires an authenticated admin (FR-012 — authorization
// is always enforced server-side, not just in the UI).
router.use(authenticate, authorize('admin'))

router.get('/users', adminController.listUsers)
router.get('/users/:userId', adminController.getUserDetail)
router.post('/users/:userId/ban', adminController.banUser)
router.post('/users/:userId/unban', adminController.unbanUser)
router.delete('/users/:userId', adminController.removeMerchant)
router.get('/products', adminController.listProducts)

module.exports = router
