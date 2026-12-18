const mongoose = require('mongoose')

const DISCOUNT_TYPES = ['percentage', 'fixed']

const couponSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    code: { type: String, required: true, trim: true, uppercase: true },
    discountType: { type: String, enum: DISCOUNT_TYPES, required: true },
    discountValue: { type: Number, required: true, min: 0.01 },
    minOrderValue: { type: Number, default: 0, min: 0 },
    globalUsageLimit: { type: Number, default: null, min: 1 },
    perCustomerUsageLimit: { type: Number, default: null, min: 1 },
    globalUsageCount: { type: Number, default: 0, min: 0 },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
    // Visibility only controls whether the coupon is advertised at checkout;
    // a hidden coupon stays fully valid when its code is entered manually.
    isVisible: { type: Boolean, default: true },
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

// Coupon codes are unique across the platform (data-model.md).
couponSchema.index({ code: 1 }, { unique: true })

// Backs the checkout "available coupons" lookup, which always filters on
// merchant + visibility + active window.
couponSchema.index({ merchantId: 1, isVisible: 1, isActive: 1, expiresAt: 1 })

const Coupon = mongoose.model('Coupon', couponSchema)

module.exports = Coupon
module.exports.DISCOUNT_TYPES = DISCOUNT_TYPES
