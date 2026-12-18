const express = require('express')

const devController = require('../controllers/devController')

const router = express.Router()

// No authentication by design — a throwaway dev/demo seeding utility, not a
// user-facing feature. Mounted only outside production (see app.js).
router.post('/seed', devController.resetAndSeed)

module.exports = router
