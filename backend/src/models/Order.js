const mongoose = require('mongoose')

const ORDER_STATUSES = ['Placed', 'Processing', 'Shipped', 'Delivered', 'Cancelled']

// Items are an immutable snapshot of what was bought, so the order still
// reads correctly after a product is edited or soft-deleted (FR-038).
const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', required: true },
    productName: { type: String, required: true },
    imageUrl: { type: String, default: '' },
    unitPrice: { type: Number, required: true, min: 0 },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: { validator: Number.isInteger, message: 'Quantity must be a whole number' },
    },
    merchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { _id: false },
)

const shippingAddressSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: true, trim: true },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    postalCode: { type: String, required: true, trim: true },
  },
  { _id: false },
)

const orderSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    items: { type: [orderItemSchema], required: true },
    shippingAddress: { type: shippingAddressSchema, required: true },
    paymentMethod: { type: String, required: true },
    couponCode: { type: String, default: null },
    couponMerchantId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    discountAmount: { type: Number, default: 0, min: 0 },
    walletAmountApplied: { type: Number, default: 0, min: 0 },
    cashbackAmount: { type: Number, default: 0, min: 0 },
    // Stamped when `cashbackAmount` actually reaches the wallet, which only
    // happens on delivery (FR-061). Doubles as the idempotency guard so a
    // merchant toggling the status back and forth cannot credit twice.
    cashbackCreditedAt: { type: Date, default: null },
    subtotal: { type: Number, required: true, min: 0 },
    total: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ORDER_STATUSES, default: 'Placed', index: true },
    placedAt: { type: Date, default: Date.now },
    cancelledAt: { type: Date, default: null },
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

orderSchema.index({ 'items.merchantId': 1 })

const Order = mongoose.model('Order', orderSchema)

module.exports = Order
module.exports.ORDER_STATUSES = ORDER_STATUSES
