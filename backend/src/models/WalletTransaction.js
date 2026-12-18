const mongoose = require('mongoose')

const TRANSACTION_TYPES = ['cashback_credit', 'spend_debit', 'reversal', 'shortfall_adjustment']

const walletTransactionSchema = new mongoose.Schema(
  {
    walletId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Wallet',
      required: true,
      immutable: true,
    },
    type: { type: String, enum: TRANSACTION_TYPES, required: true, immutable: true },
    // Positive for credits (cashback_credit), negative for debits
    // (spend_debit, reversal, shortfall_adjustment).
    amount: { type: Number, required: true, immutable: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', default: null, immutable: true },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v
        return ret
      },
    },
  },
)

// History listing is always scoped to a wallet and ordered newest-first (FR-062).
walletTransactionSchema.index({ walletId: 1, createdAt: -1 })

const WalletTransaction = mongoose.model('WalletTransaction', walletTransactionSchema)

module.exports = WalletTransaction
module.exports.TRANSACTION_TYPES = TRANSACTION_TYPES
