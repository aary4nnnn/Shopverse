const { AuthError, ForbiddenError } = require('../utilities/AppError')
const logger = require('../config/logger')

/**
 * Role-based access middleware. Must run after `authenticate`. With no
 * roles given it only enforces authentication; otherwise it also requires
 * `req.user.role` to be one of the allowed roles (FR-013, FR-014, FR-016).
 */
function authorize(...roles) {
  return function authorizeRole(req, res, next) {
    if (!req.user) {
      return next(new AuthError())
    }

    if (roles.length > 0 && !roles.includes(req.user.role)) {
      logger.audit('permission_denied', {
        userId: req.user.id,
        role: req.user.role,
        requiredRoles: roles,
        path: req.originalUrl,
        method: req.method,
      })
      return next(new ForbiddenError())
    }

    return next()
  }
}

module.exports = authorize
