const { verifyAuthToken } = require('../utilities/jwt')

/**
 * Like `authenticate`, but never rejects the request: when a well-formed,
 * valid `Authorization: ****** header is present it attaches the decoded
 * payload to `req.user`; otherwise `req.user` is simply left undefined and
 * the request proceeds as anonymous. Used by public endpoints that apply an
 * additional rule for an authenticated owner (e.g. `GET /api/products/:id`
 * letting the owning merchant see their own inactive product, contracts/api.md).
 */
function optionalAuthenticate(req, _res, next) {
  const header = req.headers.authorization || ''
  const [scheme, value] = header.split(' ')

  if (scheme !== 'Bearer' || !value) {
    return next()
  }

  try {
    req.user = verifyAuthToken(value)
  } catch {
    // Invalid/expired token on an optional-auth route: treat as anonymous
    // rather than rejecting, so public access is never blocked by a stale token.
  }

  return next()
}

module.exports = optionalAuthenticate
