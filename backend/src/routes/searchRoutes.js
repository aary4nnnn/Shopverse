const express = require('express')
const searchController = require('../controllers/searchController')
const { searchLimiter } = require('../middleware/rateLimiter')

const router = express.Router()

// Public, read-only discovery endpoints backing the navbar search experience.
router.get('/suggestions', searchController.getSuggestions)
router.get('/trending', searchController.getTrending)
router.get('/alternatives', searchController.getAlternatives)

// The only write here is an anonymous counter bump, so it is rate limited to
// keep the trending list from being trivially stuffed.
router.post('/record', searchLimiter, searchController.recordSearch)

module.exports = router
