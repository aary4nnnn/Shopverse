const mongoose = require('mongoose')

const Coupon = require('../models/Coupon')
const Order = require('../models/Order')
const User = require('../models/User')
const cartService = require('./cartService')
const Product = require('../models/Product')
const { parsePagination, buildPaginatedResponse } = require('../utilities/pagination')
const {
  AppError,
  ValidationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../utilities/AppError')

const { DISCOUNT_TYPES } = Coupon

function mapCouponError(error) {
  if (error instanceof AppError) {
    return error
  }

  if (error?.code === 11000) {
    return new ConflictError('A coupon with this code already exists', 'DUPLICATE_CODE')
  }

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid coupon data', field)
  }

  return new AppError('Coupon operation failed')
}

function round(value) {
  return Math.round(value * 100) / 100
}

function assertValidId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Coupon not found')
  }
}

function parseDate(value, field) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw new ValidationError(`${field} must be a valid date`, field)
  }
  return date
}

function parsePositiveLimit(value, field) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }

  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new ValidationError(`${field} must be a whole number of 1 or more`, field)
  }

  return parsed
}

function parseBoolean(value, field) {
  if (typeof value === 'boolean') {
    return value
  }

  const normalised = String(value).trim().toLowerCase()
  if (['true', '1'].includes(normalised)) return true
  if (['false', '0'].includes(normalised)) return false

  throw new ValidationError(`${field} must be true or false`, field)
}

/**
 * Validates the writable coupon fields (FR-054). `partial` skips presence
 * checks so PATCH can send a subset, while still validating any field that
 * *is* present.
 */
function validateCouponInput(input = {}, { partial = false } = {}) {
  const result = {}

  if (!partial || input.code !== undefined) {
    const code = String(input.code ?? '').trim().toUpperCase()
    if (code.length < 3 || code.length > 30) {
      throw new ValidationError('Code must be between 3 and 30 characters', 'code')
    }
    result.code = code
  }

  if (!partial || input.discountType !== undefined) {
    const discountType = String(input.discountType ?? '').trim().toLowerCase()
    if (!DISCOUNT_TYPES.includes(discountType)) {
      throw new ValidationError(`discountType must be one of: ${DISCOUNT_TYPES.join(', ')}`, 'discountType')
    }
    result.discountType = discountType
  }

  if (!partial || input.discountValue !== undefined) {
    const discountValue = Number(input.discountValue)
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new ValidationError('discountValue must be a number greater than 0', 'discountValue')
    }
    result.discountValue = round(discountValue)
  }

  if (input.minOrderValue !== undefined) {
    const minOrderValue = Number(input.minOrderValue)
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
      throw new ValidationError('minOrderValue must be a number of 0 or more', 'minOrderValue')
    }
    result.minOrderValue = round(minOrderValue)
  }

  if (input.globalUsageLimit !== undefined) {
    result.globalUsageLimit = parsePositiveLimit(input.globalUsageLimit, 'globalUsageLimit')
  }

  if (input.perCustomerUsageLimit !== undefined) {
    result.perCustomerUsageLimit = parsePositiveLimit(
      input.perCustomerUsageLimit,
      'perCustomerUsageLimit',
    )
  }

  if (!partial || input.startsAt !== undefined) {
    result.startsAt = parseDate(input.startsAt, 'startsAt')
  }

  if (!partial || input.expiresAt !== undefined) {
    result.expiresAt = parseDate(input.expiresAt, 'expiresAt')
  }

  // Visibility is presentation-only: it decides whether the coupon is listed
  // at checkout and never participates in validity (FR-054a).
  if (input.isVisible !== undefined) {
    result.isVisible = parseBoolean(input.isVisible, 'isVisible')
  }

  if (result.startsAt && result.expiresAt && result.startsAt >= result.expiresAt) {
    throw new ValidationError('expiresAt must be after startsAt', 'expiresAt')
  }

  return result
}

function toCouponResponse(coupon) {
  return {
    id: coupon._id?.toString?.() || coupon.id,
    merchantId: coupon.merchantId?.toString?.() || coupon.merchantId,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minOrderValue: coupon.minOrderValue ?? 0,
    globalUsageLimit: coupon.globalUsageLimit ?? null,
    perCustomerUsageLimit: coupon.perCustomerUsageLimit ?? null,
    globalUsageCount: coupon.globalUsageCount ?? 0,
    startsAt: coupon.startsAt,
    expiresAt: coupon.expiresAt,
    isActive: coupon.isActive,
    isVisible: coupon.isVisible !== false,
    createdAt: coupon.createdAt,
    updatedAt: coupon.updatedAt,
  }
}

/**
 * Checkout-facing projection. Deliberately omits usage counters and any
 * other merchant-internal bookkeeping — only what a customer needs to
 * decide whether to apply the coupon.
 */
function toAvailableCouponResponse(coupon, { discountAmount, merchantName }) {
  return {
    id: coupon._id?.toString?.() || coupon.id,
    merchantId: coupon.merchantId?.toString?.() || coupon.merchantId,
    merchantName: merchantName || null,
    code: coupon.code,
    discountType: coupon.discountType,
    discountValue: coupon.discountValue,
    minOrderValue: coupon.minOrderValue ?? 0,
    perCustomerUsageLimit: coupon.perCustomerUsageLimit ?? null,
    startsAt: coupon.startsAt,
    expiresAt: coupon.expiresAt,
    discountAmount,
  }
}

/** Loads a coupon and asserts the requesting merchant owns it (FR-054). */
async function findOwnedCoupon(couponId, merchantId) {
  assertValidId(couponId)

  const coupon = await Coupon.findById(couponId)
  if (!coupon) {
    throw new NotFoundError('Coupon not found')
  }

  if (coupon.merchantId.toString() !== String(merchantId)) {
    throw new ForbiddenError('You can only manage your own coupons')
  }

  return coupon
}

async function create(merchantId, input) {
  try {
    const fields = validateCouponInput(input)
    const created = await Coupon.create({ ...fields, merchantId })
    return toCouponResponse(created)
  } catch (error) {
    throw mapCouponError(error)
  }
}

async function listMine(merchantId, query = {}) {
  try {
    const pagination = parsePagination(query)
    const filter = { merchantId }

    const [coupons, total] = await Promise.all([
      Coupon.find(filter)
        .sort({ createdAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize),
      Coupon.countDocuments(filter),
    ])

    return buildPaginatedResponse(coupons.map(toCouponResponse), pagination, total)
  } catch (error) {
    throw mapCouponError(error)
  }
}

async function getMine(couponId, merchantId) {
  try {
    const coupon = await findOwnedCoupon(couponId, merchantId)
    return toCouponResponse(coupon)
  } catch (error) {
    throw mapCouponError(error)
  }
}

async function update(couponId, merchantId, input) {
  try {
    const coupon = await findOwnedCoupon(couponId, merchantId)
    const fields = validateCouponInput(input, { partial: true })

    Object.assign(coupon, fields)

    if (coupon.startsAt >= coupon.expiresAt) {
      throw new ValidationError('expiresAt must be after startsAt', 'expiresAt')
    }

    if (input.isActive !== undefined) {
      coupon.isActive = Boolean(input.isActive)
    }

    await coupon.save()
    return toCouponResponse(coupon)
  } catch (error) {
    throw mapCouponError(error)
  }
}

/** Soft-delete: flips `isActive` to false rather than removing the document. */
async function softDelete(couponId, merchantId) {
  try {
    const coupon = await findOwnedCoupon(couponId, merchantId)

    if (coupon.isActive) {
      coupon.isActive = false
      await coupon.save()
    }

    return toCouponResponse(coupon)
  } catch (error) {
    throw mapCouponError(error)
  }
}

/**
 * Builds the merchant-scoped cart lines (productId, quantity, unitPrice,
 * merchantId) the same way `orderService.placeOrder` does, so coupon
 * validation always reasons about the same numbers checkout will use.
 */
async function buildCartLines(customerId) {
  const cart = await cartService.getOrCreateCart(customerId)
  const productIds = cart.items.map((item) => item.productId)
  const products = productIds.length
    ? await Product.find({ _id: { $in: productIds }, isActive: true })
    : []
  const productsById = new Map(products.map((product) => [product._id.toString(), product]))

  return cart.items
    .map((item) => {
      const product = productsById.get(item.productId.toString())
      if (!product) return null

      return {
        productId: product._id,
        merchantId: product.merchantId,
        unitPrice: product.price,
        quantity: item.quantity,
      }
    })
    .filter(Boolean)
}

/**
 * Checks a coupon's active window, merchant-scoped minimum order value and
 * usage limits against a set of cart/order lines, returning a distinct
 * rejection reason per FR-057 rather than a generic failure.
 */
async function evaluateCoupon(coupon, customerId, lines) {
  const now = new Date()

  if (!coupon.isActive) {
    return { valid: false, reason: 'not_active' }
  }

  if (now < coupon.startsAt) {
    return { valid: false, reason: 'not_active' }
  }

  if (now > coupon.expiresAt) {
    return { valid: false, reason: 'expired' }
  }

  const merchantLines = lines.filter(
    (line) => line.merchantId.toString() === coupon.merchantId.toString(),
  )
  const merchantSubtotal = round(
    merchantLines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0),
  )

  if (merchantSubtotal <= 0 || merchantSubtotal < (coupon.minOrderValue ?? 0)) {
    return { valid: false, reason: 'minimum_not_met' }
  }

  if (
    coupon.globalUsageLimit !== null &&
    coupon.globalUsageLimit !== undefined &&
    coupon.globalUsageCount >= coupon.globalUsageLimit
  ) {
    return { valid: false, reason: 'limit_reached' }
  }

  if (coupon.perCustomerUsageLimit !== null && coupon.perCustomerUsageLimit !== undefined) {
    const customerUsageCount = await Order.countDocuments({
      customerId,
      couponCode: coupon.code,
      status: { $ne: 'Cancelled' },
    })

    if (customerUsageCount >= coupon.perCustomerUsageLimit) {
      return { valid: false, reason: 'limit_reached' }
    }
  }

  const discountAmount =
    coupon.discountType === 'percentage'
      ? round(Math.min(merchantSubtotal, (merchantSubtotal * coupon.discountValue) / 100))
      : round(Math.min(merchantSubtotal, coupon.discountValue))

  return {
    valid: true,
    merchantId: coupon.merchantId.toString(),
    discountAmount,
  }
}

/** Public validation endpoint: checks a code against the customer's current cart. */
async function validateForCustomer(customerId, code) {
  try {
    const trimmed = String(code ?? '').trim().toUpperCase()
    if (!trimmed) {
      throw new ValidationError('code is required', 'code')
    }

    const coupon = await Coupon.findOne({ code: trimmed })
    if (!coupon) {
      return { valid: false, reason: 'invalid' }
    }

    const lines = await buildCartLines(customerId)
    return await evaluateCoupon(coupon, customerId, lines)
  } catch (error) {
    throw mapCouponError(error)
  }
}

/**
 * Checkout "available coupons" list (FR-054a). Only coupons explicitly
 * marked visible are ever returned, so hidden codes are never leaked — but
 * every returned coupon has additionally passed the *same* `evaluateCoupon`
 * checks a manually entered code goes through, so the list only ever
 * contains coupons the customer can actually apply right now.
 */
async function listAvailableForCustomer(customerId) {
  try {
    const lines = await buildCartLines(customerId)
    if (lines.length === 0) {
      return { data: [] }
    }

    const merchantIds = [...new Set(lines.map((line) => line.merchantId.toString()))]
    const now = new Date()

    const coupons = await Coupon.find({
      merchantId: { $in: merchantIds },
      // `$ne: false` rather than `true` so coupons created before this field
      // existed stay visible, matching `toCouponResponse`'s default.
      isVisible: { $ne: false },
      isActive: true,
      startsAt: { $lte: now },
      expiresAt: { $gte: now },
    })

    const evaluations = await Promise.all(
      coupons.map(async (coupon) => ({
        coupon,
        result: await evaluateCoupon(coupon, customerId, lines),
      })),
    )

    const applicable = evaluations.filter(({ result }) => result.valid)
    const merchantNames = await loadMerchantNames(
      applicable.map(({ coupon }) => coupon.merchantId),
    )

    const data = applicable
      .map(({ coupon, result }) =>
        toAvailableCouponResponse(coupon, {
          discountAmount: result.discountAmount,
          merchantName: merchantNames.get(coupon.merchantId.toString()),
        }),
      )
      .sort((a, b) => b.discountAmount - a.discountAmount || a.code.localeCompare(b.code))

    return { data }
  } catch (error) {
    throw mapCouponError(error)
  }
}

async function loadMerchantNames(merchantIds) {
  const unique = [...new Set(merchantIds.map((id) => id.toString()))]
  if (unique.length === 0) {
    return new Map()
  }

  const merchants = await User.find({ _id: { $in: unique } }).select('name')
  return new Map(merchants.map((merchant) => [merchant._id.toString(), merchant.name]))
}

const REASON_MESSAGES = {
  invalid: 'This coupon code is invalid',
  not_active: 'This coupon is not currently active',
  expired: 'This coupon has expired',
  minimum_not_met: "This coupon's minimum order value was not met",
  limit_reached: 'This coupon has reached its usage limit',
}

const REASON_CODES = {
  invalid: 'COUPON_INVALID',
  not_active: 'COUPON_NOT_ACTIVE',
  expired: 'COUPON_EXPIRED',
  minimum_not_met: 'COUPON_MINIMUM_NOT_MET',
  limit_reached: 'COUPON_LIMIT_REACHED',
}

function conflictForReason(reason) {
  return new ConflictError(REASON_MESSAGES[reason] || 'This coupon cannot be applied', REASON_CODES[reason])
}

/**
 * Atomic, conditional usage reservation mirroring `decrementStock`: the
 * `globalUsageCount: { $lt: limit }` filter means two concurrent checkouts
 * can never both claim the last use of a capped coupon (FR-056).
 */
async function reserveUsage(coupon) {
  const filter = { _id: coupon._id, isActive: true }

  if (coupon.globalUsageLimit !== null && coupon.globalUsageLimit !== undefined) {
    filter.globalUsageCount = { $lt: coupon.globalUsageLimit }
  }

  return Coupon.findOneAndUpdate(filter, { $inc: { globalUsageCount: 1 } }, { new: true })
}

async function releaseUsage(couponId) {
  await Coupon.updateOne({ _id: couponId }, { $inc: { globalUsageCount: -1 } })
}

/**
 * Used by `orderService.placeOrder`: validates the coupon against the
 * order's own merchant-scoped lines (already stock-reserved) and, if
 * valid, atomically reserves one use. Throws a reason-specific
 * `ConflictError` instead of returning `{ valid: false }` because an
 * invalid coupon at checkout time is a failed write, not a read-only check.
 */
async function applyToOrder(customerId, code, lines) {
  const trimmed = String(code ?? '').trim().toUpperCase()
  if (!trimmed) {
    throw new ValidationError('couponCode must not be blank', 'couponCode')
  }

  const coupon = await Coupon.findOne({ code: trimmed })
  if (!coupon) {
    throw conflictForReason('invalid')
  }

  const result = await evaluateCoupon(coupon, customerId, lines)
  if (!result.valid) {
    throw conflictForReason(result.reason)
  }

  const reserved = await reserveUsage(coupon)
  if (!reserved) {
    // Another concurrent checkout claimed the last use between the check
    // above and this write.
    throw conflictForReason('limit_reached')
  }

  return {
    couponId: reserved._id,
    merchantId: result.merchantId,
    discountAmount: result.discountAmount,
  }
}

module.exports = {
  create,
  listMine,
  getMine,
  update,
  softDelete,
  validateForCustomer,
  listAvailableForCustomer,
  applyToOrder,
  releaseUsage,
  buildCartLines,
  toCouponResponse,
  DISCOUNT_TYPES,
}
