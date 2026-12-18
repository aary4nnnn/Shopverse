const rateLimit = require('express-rate-limit')

const WINDOW_MS = 15 * 60 * 1000
const MAX_ATTEMPTS = 10

/**
 * Builds a rate limiter for a sensitive auth route (FR-011), returning the
 * same `{ error: { code, message } }` envelope as the rest of the API on
 * threshold breach (`429`).
 */
function buildAuthLimiter(message) {
  return rateLimit({
    windowMs: WINDOW_MS,
    max: MAX_ATTEMPTS,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (req, res) => {
      res.status(429).json({ error: { code: 'RATE_LIMITED', message } })
    },
  })
}

const loginLimiter = buildAuthLimiter('Too many login attempts. Please try again later.')
const registerLimiter = buildAuthLimiter('Too many registration attempts. Please try again later.')
const recoveryLimiter = buildAuthLimiter('Too many recovery attempts. Please try again later.')

// Search recording is anonymous and high-frequency by nature, so it gets a
// short window with a generous cap rather than the strict auth thresholds.
const searchLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Too many searches. Please slow down.' },
    })
  },
})

module.exports = { loginLimiter, registerLimiter, recoveryLimiter, searchLimiter }
