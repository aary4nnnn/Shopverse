const env = require('./config/env')
const logger = require('./config/logger')
const { connectDB } = require('./config/db')
const seedAdmin = require('./config/seedAdmin')
const app = require('./app')

async function start() {
  await connectDB()
  await seedAdmin()

  app.listen(env.port, () => {
    logger.info(`Shopverse backend listening on port ${env.port}`)
  })
}

start().catch((err) => {
  logger.error('Failed to start server', { message: err.message, stack: err.stack })
  process.exit(1)
})
