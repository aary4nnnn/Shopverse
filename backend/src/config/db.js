const mongoose = require('mongoose')
const env = require('./env')
const logger = require('./logger')

mongoose.set('strictQuery', true)

/**
 * Opens the Mongoose connection to MongoDB. Resolves once connected;
 * rejects (letting the caller decide whether to exit) on failure.
 */
async function connectDB() {
  mongoose.connection.on('connected', () => {
    logger.info('MongoDB connection established')
  })

  mongoose.connection.on('error', (err) => {
    logger.error('MongoDB connection error', { error: err.message })
  })

  mongoose.connection.on('disconnected', () => {
    logger.warn('MongoDB connection lost')
  })

  await mongoose.connect(env.mongodbUri)

  return mongoose.connection
}

async function disconnectDB() {
  await mongoose.disconnect()
}

module.exports = connectDB
module.exports.connectDB = connectDB
module.exports.disconnectDB = disconnectDB
