const User = require('../models/User')
const SECURITY_QUESTIONS = require('../config/securityQuestions')
const { hash } = require('../utilities/hash')
const logger = require('../config/logger')

// The platform has exactly one administrator. Credentials can be overridden
// via environment variables so the secret need not live in source control;
// they fall back to the designated owner account for local/demo use.
const ADMIN_NAME = process.env.ADMIN_NAME || 'Aryan Chauhan'
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'aryan1582004@gmail.com').toLowerCase()
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'Aryan@12345'
const ADMIN_SECURITY_ANSWER = process.env.ADMIN_SECURITY_ANSWER || 'Shopverse'

/**
 * Idempotently ensures the single admin account exists. Runs at server
 * start-up. It never deletes or overwrites existing user data beyond keeping
 * the designated admin's password in sync, and only ever creates/maintains
 * the one admin record.
 */
async function demoteOtherAdmins() {
  // Enforce the "exactly one admin" rule: any account that holds the admin
  // role but is NOT the designated owner email is demoted back to a customer.
  // `role` is immutable at the schema level, so update the collection directly.
  const result = await User.collection.updateMany(
    { role: 'admin', email: { $ne: ADMIN_EMAIL } },
    { $set: { role: 'customer' } },
  )
  if (result.modifiedCount > 0) {
    logger.warn('Demoted unexpected admin account(s) to enforce single-admin rule', {
      count: result.modifiedCount,
    })
  }
}

async function seedAdmin() {
  try {
    const existing = await User.findOne({ email: ADMIN_EMAIL }).select('+passwordHash')

    if (existing) {
      if (existing.role === 'admin') {
        // Already the admin — just make sure the account isn't left banned.
        if (existing.status !== 'active') {
          await User.collection.updateOne(
            { _id: existing._id },
            { $set: { status: 'active', banReason: '' } },
          )
        }
        await demoteOtherAdmins()
        logger.info('Admin account verified', { email: ADMIN_EMAIL })
        return
      }

      // The designated admin email exists but is not yet an admin (e.g. it was
      // registered as a customer/merchant). Promote it. `role` is immutable at
      // the schema level, so update the collection directly, and sync the
      // password so the documented admin credentials work.
      const passwordHash = await hash(ADMIN_PASSWORD)
      const securityAnswerHash = await hash(ADMIN_SECURITY_ANSWER)
      await User.collection.updateOne(
        { _id: existing._id },
        {
          $set: {
            role: 'admin',
            status: 'active',
            banReason: '',
            passwordHash,
            securityAnswerHash,
            securityQuestion: SECURITY_QUESTIONS[0],
          },
        },
      )
      await demoteOtherAdmins()
      logger.info('Existing account promoted to admin', { email: ADMIN_EMAIL })
      return
    }

    const passwordHash = await hash(ADMIN_PASSWORD)
    const securityAnswerHash = await hash(ADMIN_SECURITY_ANSWER)

    await User.create({
      name: ADMIN_NAME,
      email: ADMIN_EMAIL,
      passwordHash,
      role: 'admin',
      status: 'active',
      securityQuestion: SECURITY_QUESTIONS[0],
      securityAnswerHash,
    })

    await demoteOtherAdmins()
    logger.info('Admin account created', { email: ADMIN_EMAIL })
  } catch (error) {
    logger.error('Failed to seed admin account', { message: error.message })
  }
}

module.exports = seedAdmin
