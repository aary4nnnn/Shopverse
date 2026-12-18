const mongoose = require('mongoose')

const productSchema = new mongoose.Schema(
  {
    merchantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    name: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    price: { type: Number, required: true, min: 0 },
    category: { type: String, required: true, trim: true, lowercase: true },
    brand: { type: String, trim: true, default: '' },
    imageUrl: { type: String, trim: true, default: '' },
    stock: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Stock must be a whole number',
      },
    },
    // Merchant "delete" soft-deletes so historical OrderItem snapshots survive (FR-021).
    isActive: { type: Boolean, default: true },
    averageRating: { type: Number, default: 0, min: 0, max: 5 },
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

productSchema.index({ name: 'text', description: 'text' })
productSchema.index({ category: 1, price: 1 })
productSchema.index({ brand: 1 })
productSchema.index({ averageRating: -1 })

module.exports = mongoose.model('Product', productSchema)
