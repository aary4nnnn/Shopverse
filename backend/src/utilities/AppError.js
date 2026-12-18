/**
 * Typed application errors. Each maps to a fixed HTTP status code and an
 * `error.code` string so the global error handler (middleware/errorHandler.js)
 * can translate any of these into the consistent `{ error: { code, message, field? } }`
 * envelope required by contracts/api.md, without the controller/service layer
 * needing to know about HTTP at all.
 */
class AppError extends Error {
  constructor(message, { statusCode = 500, code = 'INTERNAL_ERROR', field } = {}) {
    super(message)
    this.name = this.constructor.name
    this.statusCode = statusCode
    this.code = code
    this.field = field
    this.isOperational = true
    Error.captureStackTrace?.(this, this.constructor)
  }
}

class ValidationError extends AppError {
  constructor(message = 'Invalid request data', field) {
    super(message, { statusCode: 400, code: 'VALIDATION_ERROR', field })
  }
}

class AuthError extends AppError {
  constructor(message = 'Authentication required') {
    super(message, { statusCode: 401, code: 'AUTH_ERROR' })
  }
}

class ForbiddenError extends AppError {
  constructor(message = 'You are not permitted to perform this action') {
    super(message, { statusCode: 403, code: 'FORBIDDEN' })
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found') {
    super(message, { statusCode: 404, code: 'NOT_FOUND' })
  }
}

class ConflictError extends AppError {
  constructor(message = 'Request conflicts with current state', code = 'CONFLICT') {
    super(message, { statusCode: 409, code })
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
}
