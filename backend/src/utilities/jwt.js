const jwt = require('jsonwebtoken')
const env = require('../config/env')

const DEFAULT_EXPIRY = '7d'

/**
 * Signs a JWT embedding the user id and role (FR-005, FR-009). The payload
 * intentionally excludes any sensitive fields (password/security-answer
 * hashes) — only what the `authenticate`/`authorize` middleware need.
 */
function signAuthToken(payload, options = {}) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: DEFAULT_EXPIRY, ...options })
}

/**
 * Verifies a JWT and returns its decoded payload. Throws `jsonwebtoken`'s
 * own errors (`TokenExpiredError`, `JsonWebTokenError`) on failure — callers
 * (middleware/authenticate.js) are responsible for mapping those to AppError.
 */
function verifyAuthToken(value) {
  return jwt.verify(value, env.jwtSecret)
}

module.exports = { signAuthToken, verifyAuthToken }
