const Wallet = require('../models/Wallet')
const WalletTransaction = require('../models/WalletTransaction')
const { AppError, ConflictError } = require('../utilities/AppError')

// Flat, platform-wide cashback rate applied to every successfully placed
// order's final total (FR-061).
const CASHBACK_RATE = 0.1

function round(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100
}

function mapWalletError(error) {
  if (error instanceof AppError) {
    return error
  }
  return new AppError('Something went wrong with your wallet', { statusCode: 500 })
}

/** Every customer has exactly one wallet, created lazily on first use (FR-060). */
async function getOrCreateForCustomer(customerId) {
  const existing = await Wallet.findOne({ customerId })
  if (existing) {
    return existing
  }
  return Wallet.create({ customerId, balance: 0 })
}

function toWalletResponse(wallet, transactions) {
  return {
    balance: round(wallet.balance),
    transactions: transactions.map((transaction) => ({
      id: transaction._id?.toString?.() || transaction.id,
      type: transaction.type,
      amount: transaction.amount,
      orderId: transaction.orderId ? transaction.orderId.toString() : null,
      createdAt: transaction.createdAt,
    })),
  }
}

/** GET /api/wallet: balance plus full transaction history, newest first (FR-062). */
async function getForCustomer(customerId) {
  try {
    const wallet = await getOrCreateForCustomer(customerId)
    const transactions = await WalletTransaction.find({ walletId: wallet._id }).sort({
      createdAt: -1,
    })
    return toWalletResponse(wallet, transactions)
  } catch (error) {
    throw mapWalletError(error)
  }
}

/** Cashback credit (FR-061): always succeeds and is logged immediately. */
async function credit(customerId, amount, { orderId = null, type = 'cashback_credit' } = {}) {
  const rounded = round(amount)
  if (rounded <= 0) {
    return getOrCreateForCustomer(customerId)
  }

  const wallet = await getOrCreateForCustomer(customerId)
  const updated = await Wallet.findOneAndUpdate(
    { _id: wallet._id },
    { $inc: { balance: rounded } },
    { new: true },
  )
  await WalletTransaction.create({ walletId: wallet._id, type, amount: rounded, orderId })
  return updated
}

/**
 * Spend debit (FR-063): an atomic conditional decrement mirroring
 * `couponService`'s usage reservation — two concurrent checkouts can never
 * both spend the same balance past zero. Returns the transaction id so a
 * caller that subsequently fails to create the order can undo this exact
 * charge via `releaseDebit`.
 */
async function debit(customerId, amount, { orderId = null } = {}) {
  const rounded = round(amount)
  if (rounded <= 0) {
    return { wallet: await getOrCreateForCustomer(customerId), transactionId: null }
  }

  const wallet = await getOrCreateForCustomer(customerId)
  const updated = await Wallet.findOneAndUpdate(
    { _id: wallet._id, balance: { $gte: rounded } },
    { $inc: { balance: -rounded } },
    { new: true },
  )

  if (!updated) {
    throw new ConflictError(
      'Your wallet balance is not sufficient for this amount',
      'WALLET_INSUFFICIENT_BALANCE',
    )
  }

  const transaction = await WalletTransaction.create({
    walletId: wallet._id,
    type: 'spend_debit',
    amount: -rounded,
    orderId,
  })

  return { wallet: updated, transactionId: transaction._id }
}

/**
 * Undoes a `debit` that turned out not to correspond to a real order
 * (checkout failed after the wallet was charged) — mirrors
 * `couponService.releaseUsage` by reverting both the balance change and
 * its transaction record, so the customer's history never shows a charge
 * for an order that was never placed.
 */
async function releaseDebit(customerId, amount, transactionId) {
  const rounded = round(amount)
  if (rounded <= 0) {
    return
  }

  await Wallet.updateOne({ customerId }, { $inc: { balance: rounded } })
  if (transactionId) {
    await WalletTransaction.deleteOne({ _id: transactionId })
  }
}

/**
 * Reversal (FR-064, FR-065): floors the balance at zero rather than
 * letting it go negative when cashback already spent is reversed, and
 * records any unrecovered amount as a distinct `shortfall_adjustment`
 * instead of silently discarding it.
 */
async function reverse(customerId, amount, { orderId = null } = {}) {
  const rounded = round(amount)
  if (rounded <= 0) {
    return getOrCreateForCustomer(customerId)
  }

  const wallet = await getOrCreateForCustomer(customerId)
  const reversedAmount = round(Math.min(rounded, wallet.balance))
  const shortfallAmount = round(rounded - reversedAmount)

  let updated = wallet

  if (reversedAmount > 0) {
    updated = await Wallet.findOneAndUpdate(
      { _id: wallet._id, balance: { $gte: reversedAmount } },
      { $inc: { balance: -reversedAmount } },
      { new: true },
    )
    await WalletTransaction.create({
      walletId: wallet._id,
      type: 'reversal',
      amount: -reversedAmount,
      orderId,
    })
  }

  if (shortfallAmount > 0) {
    await WalletTransaction.create({
      walletId: wallet._id,
      type: 'shortfall_adjustment',
      amount: -shortfallAmount,
      orderId,
    })
  }

  return updated
}

module.exports = {
  CASHBACK_RATE,
  getOrCreateForCustomer,
  getForCustomer,
  credit,
  debit,
  releaseDebit,
  reverse,
}
