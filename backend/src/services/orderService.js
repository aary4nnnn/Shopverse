const mongoose = require('mongoose')

const Order = require('../models/Order')
const Product = require('../models/Product')
const cartService = require('./cartService')
const couponService = require('./couponService')
const walletService = require('./walletService')
const logger = require('../config/logger')
const { parsePagination, buildPaginatedResponse } = require('../utilities/pagination')
const {
  AppError,
  ValidationError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../utilities/AppError')

const PAYMENT_METHODS = ['card', 'upi', 'netbanking', 'cod']
const ADDRESS_FIELDS = ['fullName', 'street', 'city', 'state', 'postalCode']
const CANCELLABLE_STATUSES = ['Placed', 'Processing']

// Fulfilment statuses a merchant is allowed to send (spec §5). `Placed` is
// the initial status and is never set by a merchant; `Cancelled` stays a
// customer-only action because it restores stock.
const FULFILMENT_STATUSES = ['Processing', 'Shipped', 'Delivered']
// The single legal forward transition from each status. Fulfilment moves
// forward only — `Placed → Processing → Shipped → Delivered` — so a
// merchant can never send an order backward (e.g. Delivered → Shipped).
const NEXT_STATUS = { Placed: 'Processing', Processing: 'Shipped', Shipped: 'Delivered' }

function mapOrderError(error) {
  if (error instanceof AppError) {
    return error
  }

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid order data', field)
  }

  return new AppError('Order operation failed')
}

function round(value) {
  return Math.round(value * 100) / 100
}

function assertValidOrderId(orderId) {
  if (!mongoose.Types.ObjectId.isValid(orderId)) {
    throw new NotFoundError('Order not found')
  }
}

function validateShippingAddress(input = {}) {
  const address = {}

  for (const field of ADDRESS_FIELDS) {
    const value = String(input[field] ?? '').trim()
    if (value.length < 2) {
      throw new ValidationError(`${field} is required`, `shippingAddress.${field}`)
    }
    address[field] = value
  }

  return address
}

function validatePaymentMethod(value) {
  const method = String(value ?? '').trim().toLowerCase()

  if (!PAYMENT_METHODS.includes(method)) {
    throw new ValidationError('Choose a supported payment method', 'paymentMethod')
  }

  return method
}

/** `walletAmount` is optional; when given it must be a non-negative number (FR-063). */
function validateWalletAmount(value) {
  if (value === undefined || value === null || value === '') {
    return 0
  }

  const amount = Number(value)
  if (!Number.isFinite(amount) || amount < 0) {
    throw new ValidationError('walletAmount must be a non-negative number', 'walletAmount')
  }

  return round(amount)
}

function toOrderResponse(order) {
  return {
    id: order._id?.toString?.() || order.id,
    customerId: order.customerId?.toString?.() || order.customerId,
    items: (order.items || []).map((item) => ({
      productId: item.productId?.toString?.() || item.productId,
      productName: item.productName,
      imageUrl: item.imageUrl || '',
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      merchantId: item.merchantId?.toString?.() || item.merchantId,
      lineSubtotal: round(item.unitPrice * item.quantity),
    })),
    shippingAddress: order.shippingAddress,
    paymentMethod: order.paymentMethod,
    couponCode: order.couponCode ?? null,
    discountAmount: order.discountAmount ?? 0,
    walletAmountApplied: order.walletAmountApplied ?? 0,
    cashbackAmount: order.cashbackAmount ?? 0,
    // Cashback is earned at checkout but only paid out on delivery, so the
    // UI needs to tell "pending" apart from "in your wallet".
    cashbackCredited: Boolean(order.cashbackCreditedAt),
    cashbackCreditedAt: order.cashbackCreditedAt ?? null,
    subtotal: order.subtotal,
    total: order.total,
    status: order.status,
    itemCount: (order.items || []).length,
    totalQuantity: (order.items || []).reduce((sum, item) => sum + item.quantity, 0),
    isCancellable: CANCELLABLE_STATUSES.includes(order.status),
    placedAt: order.placedAt,
    cancelledAt: order.cancelledAt ?? null,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  }
}

/**
 * Conditional, atomic stock decrement: the `stock: { $gte: quantity }`
 * filter means two concurrent checkouts can never both win the last unit
 * (FR-036). Returns `null` when another shopper got there first.
 */
async function decrementStock(productId, quantity) {
  return Product.findOneAndUpdate(
    { _id: productId, isActive: true, stock: { $gte: quantity } },
    { $inc: { stock: -quantity } },
    { new: true },
  )
}

async function restoreStock(items) {
  await Promise.all(
    items.map((item) =>
      Product.updateOne({ _id: item.productId }, { $inc: { stock: item.quantity } }),
    ),
  )
}

/**
 * Turns the customer's cart into an immutable order. The total is always
 * recomputed from current server-side prices — any price sent by the client
 * is ignored (FR-034). Stock is taken with per-item atomic conditional
 * updates and rolled back if a later item cannot be satisfied, so an order
 * is never created against stock that was not actually reserved.
 */
async function placeOrder(customerId, input = {}) {
  let reserved = []
  let couponReservation = null
  let walletDebit = null
  let walletAmountApplied = 0

  try {
    const shippingAddress = validateShippingAddress(input.shippingAddress)
    const paymentMethod = validatePaymentMethod(input.paymentMethod)
    const requestedWalletAmount = validateWalletAmount(input.walletAmount)

    const cart = await cartService.getOrCreateCart(customerId)
    if (!cart.items.length) {
      throw new ConflictError('Your cart is empty', 'EMPTY_CART')
    }

    const products = await Product.find({ _id: { $in: cart.items.map((item) => item.productId) } })
    const productsById = new Map(products.map((product) => [product._id.toString(), product]))

    const lines = cart.items.map((item) => {
      const product = productsById.get(item.productId.toString())

      if (!product || !product.isActive) {
        throw new ConflictError(
          'A product in your cart is no longer available',
          'PRODUCT_UNAVAILABLE',
        )
      }

      if (item.quantity > product.stock) {
        throw new ConflictError(
          product.stock === 0
            ? `${product.name} is out of stock`
            : `Only ${product.stock} unit(s) of ${product.name} are available`,
          'INSUFFICIENT_STOCK',
        )
      }

      return {
        productId: product._id,
        productName: product.name,
        imageUrl: product.imageUrl || '',
        unitPrice: product.price,
        quantity: item.quantity,
        merchantId: product.merchantId,
      }
    })

    for (const line of lines) {
      const updated = await decrementStock(line.productId, line.quantity)

      if (!updated) {
        throw new ConflictError(
          `${line.productName} sold out while you were checking out`,
          'INSUFFICIENT_STOCK',
        )
      }

      reserved.push(line)
    }

    const subtotal = round(lines.reduce((sum, line) => sum + line.unitPrice * line.quantity, 0))

    // Coupon discount is computed first (FR-063) and scoped only to the
    // issuing merchant's lines (FR-055a, FR-058); a bad code fails the
    // whole checkout with a reason-specific 409 rather than being ignored.
    const couponCode = String(input.couponCode ?? '').trim()
    let discountAmount = 0
    let appliedCouponMerchantId = null

    if (couponCode) {
      couponReservation = await couponService.applyToOrder(customerId, couponCode, lines)
      discountAmount = couponReservation.discountAmount
      appliedCouponMerchantId = couponReservation.merchantId
    }

    const preWalletTotal = round(subtotal - discountAmount)

    // Wallet is applied after the coupon discount, fully or partially, and
    // is capped at what is actually owed (FR-063). The order id is minted
    // up front so the debit's ledger entry can reference it directly.
    walletAmountApplied = round(Math.min(requestedWalletAmount, preWalletTotal))
    const orderId = new mongoose.Types.ObjectId()

    if (walletAmountApplied > 0) {
      walletDebit = await walletService.debit(customerId, walletAmountApplied, { orderId })
    }

    const total = round(preWalletTotal - walletAmountApplied)
    const cashbackAmount = round(total * walletService.CASHBACK_RATE)

    const order = await Order.create({
      _id: orderId,
      customerId,
      items: lines,
      shippingAddress,
      paymentMethod,
      couponCode: couponCode || null,
      couponMerchantId: appliedCouponMerchantId,
      discountAmount,
      walletAmountApplied,
      cashbackAmount,
      subtotal,
      total,
      status: 'Placed',
      placedAt: new Date(),
    })

    reserved = []
    couponReservation = null
    walletDebit = null

    // Cashback is *earned* here but only credited once the order reaches
    // `Delivered` (FR-061) — see `creditCashbackOnDelivery`.

    cart.items = []
    await cart.save()

    logger.audit('order_placed', {
      orderId: order._id.toString(),
      customerId,
      total,
      status: order.status,
    })

    return toOrderResponse(order)
  } catch (error) {
    if (reserved.length) {
      await restoreStock(reserved).catch(() => {})
    }
    if (couponReservation) {
      await couponService.releaseUsage(couponReservation.couponId).catch(() => {})
    }
    if (walletDebit?.transactionId) {
      await walletService
        .releaseDebit(customerId, walletAmountApplied, walletDebit.transactionId)
        .catch(() => {})
    }
    throw mapOrderError(error)
  }
}

async function listMine(customerId, query = {}) {
  try {
    const pagination = parsePagination(query)
    const filter = { customerId }

    if (query.status) {
      filter.status = String(query.status)
    }

    const [orders, total] = await Promise.all([
      Order.find(filter)
        .sort({ placedAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize),
      Order.countDocuments(filter),
    ])

    return buildPaginatedResponse(orders.map(toOrderResponse), pagination, total)
  } catch (error) {
    throw mapOrderError(error)
  }
}

/** Orders are visible to their owner only (FR-040). */
async function getById(orderId, customerId) {
  try {
    assertValidOrderId(orderId)

    const order = await Order.findById(orderId)
    if (!order) {
      throw new NotFoundError('Order not found')
    }

    if (order.customerId.toString() !== String(customerId)) {
      throw new ForbiddenError('You can only view your own orders')
    }

    return toOrderResponse(order)
  } catch (error) {
    throw mapOrderError(error)
  }
}

/** Cancellation is allowed only before the order ships (FR-041). */
async function cancel(orderId, customerId) {
  try {
    assertValidOrderId(orderId)

    const order = await Order.findById(orderId)
    if (!order) {
      throw new NotFoundError('Order not found')
    }

    if (order.customerId.toString() !== String(customerId)) {
      throw new ForbiddenError('You can only cancel your own orders')
    }

    if (!CANCELLABLE_STATUSES.includes(order.status)) {
      throw new ConflictError(
        order.status === 'Cancelled'
          ? 'This order is already cancelled'
          : `An order that is already ${order.status.toLowerCase()} cannot be cancelled`,
        'NOT_CANCELLABLE',
      )
    }

    await restoreStock(order.items)

    // Only reverse what actually reached the wallet. Cashback is credited
    // on delivery, so a cancellable (pre-shipping) order normally has none
    // — reversing unconditionally would wrongly debit the customer.
    if (order.cashbackCreditedAt && order.cashbackAmount > 0) {
      await walletService.reverse(customerId, order.cashbackAmount, { orderId: order._id })
      order.cashbackCreditedAt = null
    }

    order.status = 'Cancelled'
    order.cancelledAt = new Date()
    await order.save()

    logger.audit('order_status_change', {
      orderId: order._id.toString(),
      customerId,
      status: 'Cancelled',
    })

    return toOrderResponse(order)
  } catch (error) {
    throw mapOrderError(error)
  }
}

/**
 * Merchant view of an order: only the items this merchant actually sells,
 * plus a subtotal scoped to them, so one merchant never sees another's
 * line items or revenue (FR-042).
 */
function toMerchantOrderResponse(order, merchantId) {
  const base = toOrderResponse(order)
  const items = base.items.filter((item) => String(item.merchantId) === String(merchantId))

  return {
    ...base,
    items,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    merchantSubtotal: round(items.reduce((sum, item) => sum + item.lineSubtotal, 0)),
    isCancellable: false,
    nextStatus: NEXT_STATUS[order.status] ?? null,
    // Forward-only: the only status a merchant may set is the next one in
    // the lifecycle. A delivered or cancelled order has none.
    settableStatuses: NEXT_STATUS[order.status] ? [NEXT_STATUS[order.status]] : [],
  }
}

async function listForMerchant(merchantId, query = {}) {
  try {
    const pagination = parsePagination(query)
    const filter = { 'items.merchantId': merchantId }

    if (query.status) {
      filter.status = String(query.status)
    }

    const [orders, total] = await Promise.all([
      Order.find(filter).sort({ placedAt: -1 }).skip(pagination.skip).limit(pagination.pageSize),
      Order.countDocuments(filter),
    ])

    return buildPaginatedResponse(
      orders.map((order) => toMerchantOrderResponse(order, merchantId)),
      pagination,
      total,
    )
  } catch (error) {
    throw mapOrderError(error)
  }
}

/**
 * Credits the order's earned cashback the first time it reaches
 * `Delivered` (FR-061a).
 *
 * The claim is an atomic conditional update mirroring
 * `couponService.reserveUsage`: the `cashbackCreditedAt: null` filter means
 * two concurrent "mark delivered" requests can never both pay out, which
 * the in-memory check alone cannot guarantee (data-model.md cross-entity
 * invariants). If the wallet write then fails the claim is released, so
 * delivery can be retried rather than silently swallowing the cashback.
 */
async function creditCashbackOnDelivery(order) {
  if (order.status !== 'Delivered') return
  if (order.cashbackCreditedAt) return
  if (!(order.cashbackAmount > 0)) return

  const creditedAt = new Date()
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, cashbackCreditedAt: null },
    { $set: { cashbackCreditedAt: creditedAt } },
  )

  if (!claimed) return

  try {
    await walletService.credit(order.customerId, order.cashbackAmount, {
      orderId: order._id,
      type: 'cashback_credit',
    })
  } catch (error) {
    await Order.updateOne(
      { _id: order._id },
      { $set: { cashbackCreditedAt: null } },
    ).catch(() => {})
    throw error
  }

  order.cashbackCreditedAt = creditedAt
}

/**
 * Sets fulfilment status. Only a merchant with items in the order may
 * change it, and only one step forward along
 * `Placed → Processing → Shipped → Delivered` (FR-043, spec §5). Any
 * backward or skipping move (e.g. Delivered → Shipped) is rejected with
 * `422 INVALID_STATUS_TRANSITION`. A customer-cancelled order is frozen.
 */
async function updateStatus(orderId, merchantId, status) {
  try {
    assertValidOrderId(orderId)

    if (!FULFILMENT_STATUSES.includes(status)) {
      throw new ValidationError('Choose a valid order status', 'status')
    }

    const order = await Order.findById(orderId)
    if (!order) {
      throw new NotFoundError('Order not found')
    }

    const ownsItems = order.items.some(
      (item) => item.merchantId.toString() === String(merchantId),
    )
    if (!ownsItems) {
      throw new ForbiddenError('This order contains none of your products')
    }

    if (order.status === 'Cancelled') {
      throw new ConflictError('A cancelled order can no longer be updated', 'ORDER_CANCELLED')
    }

    if (status !== NEXT_STATUS[order.status]) {
      throw new AppError(
        `An order that is ${order.status} cannot be moved to ${status}`,
        { statusCode: 422, code: 'INVALID_STATUS_TRANSITION' },
      )
    }

    order.status = status
    await creditCashbackOnDelivery(order)
    await order.save()

    logger.audit('order_status_change', {
      orderId: order._id.toString(),
      merchantId,
      status,
    })

    return toMerchantOrderResponse(order, merchantId)
  } catch (error) {
    throw mapOrderError(error)
  }
}

module.exports = {
  placeOrder,
  listMine,
  getById,
  cancel,
  listForMerchant,
  updateStatus,
  toOrderResponse,
  toMerchantOrderResponse,
  PAYMENT_METHODS,
  CANCELLABLE_STATUSES,
  FULFILMENT_STATUSES,
}
