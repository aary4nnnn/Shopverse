/**
 * Single seed command: demo logins + the existing catalogue under two merchants.
 * Each run RESETS only the seed-owned demo data (the two seed merchants'
 * products, plus any superseded legacy demo merchants) and prints every login.
 *
 * Scoped by design — real users, orders, carts, wallets and other merchants are
 * never touched (AGENTS.md: never reset database data).
 */

const mongoose = require('mongoose')

const { connectDB, disconnectDB } = require('../src/config/db')
const User = require('../src/models/User')
const Product = require('../src/models/Product')
const { hash } = require('../src/utilities/hash')
const SECURITY_QUESTIONS = require('../src/config/securityQuestions')
const { MERCHANTS, ACCOUNTS, PRODUCT_MERCHANT_MAP, PRODUCTS } = require('./catalogueSeedData')

const DEMO_PASSWORD = 'Shopverse123!'
const DEMO_ANSWER = 'shopverse'

// Demo merchants from the previous seed design — removed on each run.
const LEGACY_MERCHANT_EMAILS = [
  'urban.thread@shopverse.test',
  'volt.electronics@shopverse.test',
  'haven.home@shopverse.test',
  'aarav.mehta@shopverse-demo.test',
  'priya.nair@shopverse-demo.test',
  'noah.williams@shopverse-demo.test',
  'sara.ahmed@shopverse-demo.test',
]

async function upsertUser({ name, email, role }) {
  const passwordHash = await hash(DEMO_PASSWORD)
  const securityAnswerHash = await hash(DEMO_ANSWER)

  const existing = await User.findOne({ email })
  if (!existing) {
    const created = await User.create({
      name,
      email,
      role,
      status: 'active',
      passwordHash,
      securityQuestion: SECURITY_QUESTIONS[0],
      securityAnswerHash,
    })
    return created._id
  }

  // role is immutable in the schema, so sync via the raw collection.
  await User.collection.updateOne(
    { _id: existing._id },
    {
      $set: {
        name,
        role,
        status: 'active',
        banReason: '',
        passwordHash,
        securityQuestion: SECURITY_QUESTIONS[0],
        securityAnswerHash,
      },
    },
  )
  return existing._id
}

function logCredentials(accounts) {
  console.log('\nDemo logins (all share the same credentials):')
  console.log(`  Password:        ${DEMO_PASSWORD}`)
  console.log(`  Security answer: ${DEMO_ANSWER}`)
  console.log('  --------------------------------------------------')
  for (const a of accounts) {
    console.log(`  ${a.role.padEnd(9)} ${a.email.padEnd(22)} (${a.name})`)
  }
  console.log('')
}

async function run() {
  await connectDB()

  // Accounts are upserted (not dropped) so their ids — and anything tied to
  // them, like the customer's orders — stay stable across runs.
  for (const account of ACCOUNTS) await upsertUser(account)

  const merchantIdByKey = new Map()
  for (const m of MERCHANTS) {
    merchantIdByKey.set(m.key, await upsertUser({ name: m.name, email: m.email, role: 'merchant' }))
  }

  // Reset the seed-owned catalogue only.
  const seedMerchantIds = [...merchantIdByKey.values()]
  const wipedCurrent = await Product.deleteMany({ merchantId: { $in: seedMerchantIds } })

  const legacy = await User.find({ email: { $in: LEGACY_MERCHANT_EMAILS } }, '_id')
  const legacyIds = legacy.map((u) => u._id)
  const wipedLegacy = await Product.deleteMany({ merchantId: { $in: legacyIds } })
  await User.deleteMany({ email: { $in: LEGACY_MERCHANT_EMAILS } })

  // Recreate the catalogue fresh under the two seed merchants.
  const docs = PRODUCTS.map(({ merchant, ...fields }) => {
    const merchantId = merchantIdByKey.get(PRODUCT_MERCHANT_MAP[merchant])
    if (!merchantId) throw new Error(`No merchant mapped for product key "${merchant}"`)
    return { ...fields, merchantId, isActive: true }
  })
  await Product.insertMany(docs)

  console.log(
    `Reset demo catalogue: removed ${wipedCurrent.deletedCount} current + ` +
      `${wipedLegacy.deletedCount} legacy product(s) and ${legacyIds.length} legacy merchant(s).`,
  )
  console.log(`Seeded ${docs.length} products across ${MERCHANTS.length} merchants.`)

  logCredentials([...ACCOUNTS, ...MERCHANTS.map((m) => ({ ...m, role: 'merchant' }))])
}

run()
  .catch((error) => {
    console.error('Seed failed:', error.message)
    process.exitCode = 1
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) await disconnectDB()
  })
