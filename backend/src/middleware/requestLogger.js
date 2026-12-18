const logger = require('../config/logger')

/**
 * Logs every request's method/path/status/duration/user-id once the
 * response has finished sending.
 */
function requestLogger(req, res, next) {
  const startedAt = process.hrtime.bigint()

  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6

    logger.info('request completed', {
      method: req.method,
      path: req.originalUrl,
      status: res.statusCode,
      durationMs: Math.round(durationMs * 100) / 100,
      userId: req.user?.id ?? null,
    })
  })

  next()
}

module.exports = requestLogger
