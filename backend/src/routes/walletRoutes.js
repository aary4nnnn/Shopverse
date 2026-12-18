const express = require('express')

const walletController = require('../controllers/walletController')
const authenticate = require('../middleware/authenticate')
const authorize = require('../middleware/authorize')

const router = express.Router()

// Wallet viewing is restricted to the owning customer; merchants get a 403
// from `authorize` before the controller even runs (FR-066).
router.get('/', authenticate, authorize('customer'), walletController.getWallet)

module.exports = router
