const mongoose = require('mongoose')

const Cart = require('../models/Cart')
const Product = require('../models/Product')
const {
  AppError,
  ValidationError,
  NotFoundError,
  ConflictError,
} = require('../utilities/AppError')

function mapCartError(error) {
  if (error instanceof AppError) {
    return error
  }

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid cart data', field)
  }

  return new AppError('Cart operation failed')
}

function assertValidProductId(productId) {
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    throw new NotFoundError('Product not found')
  }
}

/** Quantities are whole units of 1 or more (FR-029). */
function parseQuantity(value) {
  const quantity = Number(value)

  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new ValidationError('Quantity must be a whole number of 1 or more', 'quantity')
  }

  return quantity
}

function round(value) {
  return Math.round(value * 100) / 100
}

/** A purchasable product is one that exists and is still listed (FR-030). */
async function loadPurchasableProduct(productId) {
  assertValidProductId(productId)

  const product = await Product.findById(productId)
  if (!product || !product.isActive) {
    throw new NotFoundError('Product not found')
  }

  return product
}

function assertStockCovers(product, quantity) {
  if (quantity > product.stock) {
    throw new ConflictError(
      product.stock === 0
        ? `${product.name} is out of stock`
        : `Only ${product.stock} unit(s) of ${product.name} are available`,
      'INSUFFICIENT_STOCK',
    )
  }
}

async function getOrCreateCart(customerId) {
  const existing = await Cart.findOne({ customerId })
  if (existing) {
    return existing
  }

  return Cart.create({ customerId, items: [] })
}

function findItem(cart, productId) {
  return cart.items.find((item) => item.productId.toString() === String(productId))
}

/** Collapses any duplicate lines for the same product into one (FR-029). */
function mergeDuplicateLines(items) {
  const merged = new Map()

  for (const item of items) {
    const key = item.productId.toString()
    const existing = merged.get(key)

    if (existing) {
      existing.quantity += item.quantity
    } else {
      merged.set(key, { productId: item.productId, quantity: item.quantity })
    }
  }

  return [...merged.values()]
}

/**
 * Builds the API response. Line subtotals and the cart total are computed
 * at read time from each product's *current* price and are never stored
 * (FR-032). Items whose product has since been removed or de-listed are
 * surfaced as unavailable and excluded from the total rather than silently
 * dropped, so the shopper can see what changed.
 */
async function buildCartResponse(cart) {
  const lines = mergeDuplicateLines(cart.items)
  const productIds = lines.map((item) => item.productId)
  const products = productIds.length ? await Product.find({ _id: { $in: productIds } }) : []
  const productsById = new Map(products.map((product) => [product._id.toString(), product]))

  const items = lines.map((item) => {
    const product = productsById.get(item.productId.toString())
    const isAvailable = Boolean(product && product.isActive)
    const price = isAvailable ? product.price : 0

    return {
      productId: item.productId.toString(),
      quantity: item.quantity,
      name: product?.name ?? 'Unavailable product',
      description: product?.description ?? '',
      imageUrl: product?.imageUrl ?? '',
      category: product?.category ?? '',
      price,
      stock: isAvailable ? product.stock : 0,
      isAvailable,
      // Flags a line the shopper must shrink before checkout — stock can
      // drop after the item was added (FR-031).
      exceedsStock: isAvailable && item.quantity > product.stock,
      lineSubtotal: round(price * item.quantity),
    }
  })

  const purchasable = items.filter((item) => item.isAvailable && !item.exceedsStock)

  return {
    items,
    itemCount: items.length,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    total: round(purchasable.reduce((sum, item) => sum + item.lineSubtotal, 0)),
    hasUnavailableItems: items.some((item) => !item.isAvailable || item.exceedsStock),
    updatedAt: cart.updatedAt,
  }
}

async function get(customerId) {
  try {
    const cart = await getOrCreateCart(customerId)
    return await buildCartResponse(cart)
  } catch (error) {
    throw mapCartError(error)
  }
}

/** Adding an existing product merges into that line rather than duplicating it. */
async function addItem(customerId, input = {}) {
  try {
    const quantity = parseQuantity(input.quantity ?? 1)
    const product = await loadPurchasableProduct(input.productId)

    const cart = await getOrCreateCart(customerId)
    const existing = findItem(cart, product._id)
    const nextQuantity = (existing?.quantity ?? 0) + quantity

    assertStockCovers(product, nextQuantity)

    if (existing) {
      existing.quantity = nextQuantity
    } else {
      cart.items.push({ productId: product._id, quantity: nextQuantity })
    }

    await cart.save()
    return await buildCartResponse(cart)
  } catch (error) {
    throw mapCartError(error)
  }
}

async function updateItem(customerId, productId, input = {}) {
  try {
    const quantity = parseQuantity(input.quantity)
    const product = await loadPurchasableProduct(productId)

    const cart = await getOrCreateCart(customerId)
    const existing = findItem(cart, product._id)

    if (!existing) {
      throw new NotFoundError('Item not in cart')
    }

    assertStockCovers(product, quantity)

    existing.quantity = quantity
    await cart.save()

    return await buildCartResponse(cart)
  } catch (error) {
    throw mapCartError(error)
  }
}

async function removeItem(customerId, productId) {
  try {
    assertValidProductId(productId)

    const cart = await getOrCreateCart(customerId)
    const existing = findItem(cart, productId)

    if (!existing) {
      throw new NotFoundError('Item not in cart')
    }

    cart.items = cart.items.filter((item) => item.productId.toString() !== String(productId))
    await cart.save()

    return await buildCartResponse(cart)
  } catch (error) {
    throw mapCartError(error)
  }
}

async function clear(customerId) {
  try {
    const cart = await getOrCreateCart(customerId)

    if (cart.items.length > 0) {
      cart.items = []
      await cart.save()
    }

    return await buildCartResponse(cart)
  } catch (error) {
    throw mapCartError(error)
  }
}

module.exports = {
  get,
  addItem,
  updateItem,
  removeItem,
  clear,
  getOrCreateCart,
  buildCartResponse,
}
