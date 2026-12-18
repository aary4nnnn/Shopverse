const mongoose = require('mongoose')

/**
 * Aggregated counter for storefront search terms. Powers the "trending
 * searches" panel shown when the navbar search is focused — only the
 * normalised term and a tally are stored, never who searched for it.
 */
const searchTermSchema = new mongoose.Schema(
  {
    term: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },
    count: { type: Number, default: 0, min: 0 },
    lastSearchedAt: { type: Date, default: Date.now },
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

searchTermSchema.index({ count: -1, lastSearchedAt: -1 })

module.exports = mongoose.model('SearchTerm', searchTermSchema)
