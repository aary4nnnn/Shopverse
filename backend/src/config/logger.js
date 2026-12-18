const winston = require('winston')

const { combine, timestamp, errors, json, colorize, printf } = winston.format

const isProduction = process.env.NODE_ENV === 'production'

const devFormat = combine(
  colorize(),
  timestamp({ format: 'HH:mm:ss' }),
  printf(({ level, message, timestamp: ts, ...meta }) => {
    const rest = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : ''
    return `${ts} ${level}: ${message}${rest}`
  }),
)

const prodFormat = combine(timestamp(), errors({ stack: true }), json())

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: isProduction ? prodFormat : devFormat,
  transports: [new winston.transports.Console()],
})

// Keys that must never reach the audit log, even if a caller passes them
// in by mistake (FR-053: audit log may record security events but not
// credentials or tokens).
const SENSITIVE_KEYS = new Set(['password', 'newPassword', 'securityAnswer', 'token', 'passwordHash', 'securityAnswerHash'])

function sanitizeAuditDetails(details) {
  const safe = {}
  for (const [key, value] of Object.entries(details || {})) {
    if (!SENSITIVE_KEYS.has(key)) {
      safe[key] = value
    }
  }
  return safe
}

/**
 * Records a security-relevant event (registration, login, password reset,
 * permission denial, order placement/status change — FR-053) as a
 * distinctly-tagged, credential-free log entry.
 */
logger.audit = function audit(event, details = {}) {
  logger.info(event, { audit: true, ...sanitizeAuditDetails(details) })
}

module.exports = logger
