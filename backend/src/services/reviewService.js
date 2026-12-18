const mongoose = require('mongoose')

const Review = require('../models/Review')
const Product = require('../models/Product')
const Order = require('../models/Order')
const { parsePagination, buildPaginatedResponse } = require('../utilities/pagination')
const {
  AppError,
  ValidationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../utilities/AppError')

function mapReviewError(error) {
  if (error instanceof AppError) {
    return error
  }

  // A race between the pre-check and the write still lands on the unique
  // (productId, customerId) index — translate that into the same 409.
  if (error?.code === 11000) {
    return new ConflictError('You have already reviewed this product', 'DUPLICATE_REVIEW')
  }

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid review data', field)
  }

  return new AppError('Review operation failed')
}

function assertValidId(id, message) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError(message)
  }
}

function round(value) {
  return Math.round(value * 100) / 100
}

function parseRating(value) {
  const rating = Number(value)

  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new ValidationError('Rating must be a whole number from 1 to 5', 'rating')
  }

  return rating
}

function toReviewResponse(review) {
  return {
    id: review._id?.toString?.() || review.id,
    productId: review.productId?.toString?.() || review.productId,
    customerId: review.customerId?.toString?.() || review.customerId,
    rating: review.rating,
    comment: review.comment || '',
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
  }
}

/** Recomputes and persists the product's average rating (FR-049). */
async function recalculateAverageRating(productId) {
  const [result] = await Review.aggregate([
    { $match: { productId: new mongoose.Types.ObjectId(productId) } },
    { $group: { _id: '$productId', average: { $avg: '$rating' } } },
  ])

  await Product.updateOne(
    { _id: productId },
    { averageRating: result ? round(result.average) : 0 },
  )
}

/**
 * A customer may review a product only once they have a `Delivered` order
 * that contains it (FR-045).
 */
async function assertCanReview(customerId, productId) {
  const hasDeliveredOrder = await Order.exists({
    customerId,
    status: 'Delivered',
    'items.productId': productId,
  })

  if (!hasDeliveredOrder) {
    throw new ForbiddenError('You can only review a product from a delivered order')
  }
}

async function loadVisibleProduct(productId) {
  assertValidId(productId, 'Product not found')

  const product = await Product.findOne({ _id: productId, isActive: true })
  if (!product) {
    throw new NotFoundError('Product not found')
  }

  return product
}

/** Public: every review for a product plus its average rating. */
async function list(productId) {
  try {
    const product = await loadVisibleProduct(productId)
    const reviews = await Review.find({ productId }).sort({ createdAt: -1 })

    return {
      data: reviews.map(toReviewResponse),
      total: reviews.length,
      averageRating: product.averageRating ?? 0,
    }
  } catch (error) {
    throw mapReviewError(error)
  }
}

/** Create a review: verified-purchaser precondition, one review per product (FR-045, FR-046). */
async function create(productId, customerId, input = {}) {
  try {
    await loadVisibleProduct(productId)

    const rating = parseRating(input.rating)
    const comment = String(input.comment ?? '').trim()

    await assertCanReview(customerId, productId)

    const existing = await Review.findOne({ productId, customerId })
    if (existing) {
      throw new ConflictError('You have already reviewed this product', 'DUPLICATE_REVIEW')
    }

    const review = await Review.create({ productId, customerId, rating, comment })
    await recalculateAverageRating(productId)

    return toReviewResponse(review)
  } catch (error) {
    throw mapReviewError(error)
  }
}

async function loadOwnReview(reviewId, customerId) {
  assertValidId(reviewId, 'Review not found')

  const review = await Review.findById(reviewId)
  if (!review) {
    throw new NotFoundError('Review not found')
  }

  if (review.customerId.toString() !== String(customerId)) {
    throw new ForbiddenError('You can only manage your own review')
  }

  return review
}

async function update(reviewId, customerId, input = {}) {
  try {
    const review = await loadOwnReview(reviewId, customerId)

    if (input.rating !== undefined) {
      review.rating = parseRating(input.rating)
    }

    if (input.comment !== undefined) {
      review.comment = String(input.comment ?? '').trim()
    }

    await review.save()
    await recalculateAverageRating(review.productId)

    return toReviewResponse(review)
  } catch (error) {
    throw mapReviewError(error)
  }
}

async function remove(reviewId, customerId) {
  try {
    const review = await loadOwnReview(reviewId, customerId)

    await review.deleteOne()
    await recalculateAverageRating(review.productId)

    return { success: true }
  } catch (error) {
    throw mapReviewError(error)
  }
}

/**
 * The signed-in customer's own reviews, newest first (FR-047). Each row
 * carries a lightweight `product` summary so the profile tab can link back
 * to what was reviewed; it is `null` when the product has since been
 * delisted, which the UI renders as "Product no longer available".
 */
async function listForCustomer(customerId, query = {}) {
  try {
    const pagination = parsePagination(query)
    const filter = { customerId }

    const [reviews, total] = await Promise.all([
      Review.find(filter)
        .sort({ createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize),
      Review.countDocuments(filter),
    ])

    const productIds = reviews.map((review) => review.productId)
    const products = productIds.length
      ? await Product.find({ _id: { $in: productIds }, isActive: true }).select('name imageUrl')
      : []
    const productsById = new Map(products.map((product) => [product._id.toString(), product]))

    const data = reviews.map((review) => {
      const product = productsById.get(review.productId.toString())

      return {
        ...toReviewResponse(review),
        product: product
          ? {
              id: product._id.toString(),
              name: product.name,
              imageUrl: product.imageUrl || '',
            }
          : null,
      }
    })

    return buildPaginatedResponse(data, pagination, total)
  } catch (error) {
    throw mapReviewError(error)
  }
}

module.exports = { list, create, update, remove, listForCustomer, toReviewResponse }
