const { verifyAuthToken } = require('../utilities/jwt')
const { AuthError } = require('../utilities/AppError')

/**
 * Verifies the `Authorization: Bearer <token>` header and attaches the
 * decoded payload (`{ id, role }`) to `req.user` (FR-005, FR-009).
 *
 * Ban enforcement happens at login (a banned account cannot obtain a fresh
 * token) and a banned merchant's products are delisted immediately; this
 * keeps the request path stateless/synchronous.
 */
function authenticate(req, res, next) {
  const header = req.headers.authorization || ''
  const [scheme, value] = header.split(' ')

  if (scheme !== 'Bearer' || !value) {
    return next(new AuthError('Missing or malformed Authorization header'))
  }

  try {
    req.user = verifyAuthToken(value)
    return next()
  } catch {
    return next(new AuthError('Invalid or expired session'))
  }
}

module.exports = authenticate
