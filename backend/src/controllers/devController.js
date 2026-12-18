const asyncHandler = require('../utilities/asyncHandler')
const seedService = require('../services/seedService')

/**
 * Destructive dev/demo utility: wipes every collection and reseeds a fixed
 * set of demo merchants with product listings. Intentionally unauthenticated
 * and only mounted outside production (see app.js) — not part of any user
 * story's functional requirements.
 */
const resetAndSeed = asyncHandler(async (req, res) => {
  const summary = await seedService.resetAndSeed()
  res.status(200).json({ message: 'Database reset and reseeded with mock data', ...summary })
})

module.exports = { resetAndSeed }
