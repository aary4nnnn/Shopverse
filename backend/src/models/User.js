const mongoose = require('mongoose')

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Mirrors Order's shippingAddress shape so a saved address can be copied
// straight onto an order, plus book-keeping fields the order has no use for.
const addressSchema = new mongoose.Schema(
  {
    label: { type: String, trim: true, default: '' },
    fullName: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
    type: { type: String, enum: ['shipping', 'billing'], default: 'shipping' },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true },
)

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      match: EMAIL_REGEX,
    },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['customer', 'merchant', 'admin'],
      required: true,
      immutable: true,
    },
    // Moderation state. Admins can ban an account (e.g. a merchant engaged in
    // bad activity); a banned account cannot authenticate. Admin accounts are
    // never bannable (enforced in the admin service).
    status: { type: String, enum: ['active', 'banned'], default: 'active' },
    banReason: { type: String, trim: true, default: '', maxlength: 500 },
    securityQuestion: { type: String, required: true },
    securityAnswerHash: { type: String, required: true, select: false },
    avatarUrl: { type: String, trim: true, default: '', maxlength: 500 },
    addresses: { type: [addressSchema], default: [] },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.passwordHash
        delete ret.securityAnswerHash
        delete ret.__v
        return ret
      },
    },
  },
)

module.exports = mongoose.model('User', userSchema)
