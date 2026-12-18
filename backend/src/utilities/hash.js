const bcrypt = require('bcrypt')

const SALT_ROUNDS = 10

/**
 * Hashes a plaintext value (password or security answer) with bcrypt.
 * Used for both FR-004 (password) and FR-010 (security answer) — the
 * hashing scheme is identical, only the stored field differs.
 */
async function hash(plainText) {
  return bcrypt.hash(plainText, SALT_ROUNDS)
}

/**
 * Compares a plaintext value against a bcrypt hash. Returns a boolean,
 * never throws on mismatch.
 */
async function compare(plainText, hashedValue) {
  if (!plainText || !hashedValue) return false
  return bcrypt.compare(plainText, hashedValue)
}

module.exports = { hash, compare }
