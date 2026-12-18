const mongoose = require('mongoose')

const walletSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    balance: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v
        return ret
      },
    },
  },
)

// One wallet per customer (FR-060).
walletSchema.index({ customerId: 1 }, { unique: true })

const Wallet = mongoose.model('Wallet', walletSchema)

module.exports = Wallet
