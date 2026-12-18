const { AppError } = require('../utilities/AppError')
const logger = require('../config/logger')

/**
 * Global error-handling middleware (registered last in app.js). Maps
 * `AppError` subclasses to the consistent `{ error: { code, message, field? } }`
 * envelope (FR-050, FR-051); anything else is logged and returned as an
 * opaque 500 so internals never leak to clients.
 */
// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof AppError) {
    if (err.statusCode >= 500) {
      logger.error(err.message, { code: err.code, stack: err.stack })
    }

    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(err.field ? { field: err.field } : {}),
      },
    })
  }

  logger.error('Unhandled error', { message: err.message, stack: err.stack })

  return res.status(500).json({
    error: { code: 'INTERNAL_ERROR', message: 'An unexpected error occurred' },
  })
}

module.exports = errorHandler
