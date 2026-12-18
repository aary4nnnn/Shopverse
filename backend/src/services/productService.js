const mongoose = require('mongoose')

const Product = require('../models/Product')
const { parsePagination, buildPaginatedResponse } = require('../utilities/pagination')
const {
  AppError,
  ValidationError,
  ForbiddenError,
  NotFoundError,
} = require('../utilities/AppError')

const MAX_NAME_LENGTH = 120
const MAX_DESCRIPTION_LENGTH = 2000
const MAX_BRAND_LENGTH = 60
const IMAGE_URL_REGEX = /^https?:\/\/\S+$/i
// Images are referenced by URL rather than uploaded as binary data, so
// "format" is enforced via the URL's file extension and "size" is
// approximated with a generous max URL length (FR-027).
const APPROVED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg']
const MAX_IMAGE_URL_LENGTH = 2048

function hasApprovedImageExtension(url) {
  try {
    const { pathname } = new URL(url)
    const lowerPath = pathname.toLowerCase()
    return APPROVED_IMAGE_EXTENSIONS.some((extension) => lowerPath.endsWith(extension))
  } catch {
    return false
  }
}

/** Sort keys accepted by the public catalogue, mapped to Mongo sort specs. */
const SORT_OPTIONS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
  name_asc: { name: 1 },
  name_desc: { name: -1 },
  rating: { averageRating: -1 },
}

const DEFAULT_SORT = 'newest'

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function resolveSort(sort) {
  const key = String(sort ?? '').trim()

  if (key && !SORT_OPTIONS[key]) {
    throw new ValidationError(
      `Sort must be one of: ${Object.keys(SORT_OPTIONS).join(', ')}`,
      'sort',
    )
  }

  // `_id` breaks ties so pagination stays deterministic when several
  // products share the same sort value (e.g. a bulk import giving every
  // row the same `createdAt`), which would otherwise repeat or skip items
  // across pages.
  return { ...SORT_OPTIONS[key || DEFAULT_SORT], _id: -1 }
}

/** Parses an optional price bound, rejecting non-numeric/negative values with a 400. */
function parsePriceBound(value, field) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }

  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new ValidationError(`${field} must be a number of 0 or more`, field)
  }

  return parsed
}

/** Parses the `minRating` facet, which is only meaningful between 0 and 5. */
function parseMinRating(value) {
  if (value === undefined || value === null || String(value).trim() === '') {
    return null
  }

  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 5) {
    throw new ValidationError('minRating must be a number between 0 and 5', 'minRating')
  }

  return parsed
}

function mapProductError(error) {
  if (error instanceof AppError) {
    return error
  }

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid product data', field)
  }

  return new AppError('Product operation failed')
}

/**
 * Public-facing projection: identical to `toProductResponse` minus
 * `merchantId`, so the anonymous catalogue never leaks seller identity
 * (contracts/api.md, Products table).
 */
function toPublicProductResponse(product) {
  const publicFields = toProductResponse(product)
  delete publicFields.merchantId
  return publicFields
}

function toProductResponse(product) {
  return {
    id: product._id?.toString?.() || product.id,
    merchantId: product.merchantId?.toString?.() || product.merchantId,
    name: product.name,
    description: product.description,
    price: product.price,
    category: product.category,
    brand: product.brand || '',
    imageUrl: product.imageUrl || '',
    stock: product.stock,
    isActive: product.isActive,
    averageRating: product.averageRating ?? 0,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  }
}

function assertValidId(id) {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new NotFoundError('Product not found')
  }
}

/**
 * Validates the writable product fields (FR-018–FR-020). `partial` skips
 * presence checks so PATCH can send a subset, while still validating any
 * field that *is* present.
 */
function validateProductInput(input = {}, { partial = false } = {}) {
  const result = {}

  if (!partial || input.name !== undefined) {
    const name = String(input.name ?? '').trim()
    if (name.length < 2 || name.length > MAX_NAME_LENGTH) {
      throw new ValidationError(
        `Name must be between 2 and ${MAX_NAME_LENGTH} characters`,
        'name',
      )
    }
    result.name = name
  }

  if (!partial || input.description !== undefined) {
    const description = String(input.description ?? '').trim()
    if (description.length < 10 || description.length > MAX_DESCRIPTION_LENGTH) {
      throw new ValidationError(
        `Description must be between 10 and ${MAX_DESCRIPTION_LENGTH} characters`,
        'description',
      )
    }
    result.description = description
  }

  if (!partial || input.price !== undefined) {
    const price = Number(input.price)
    if (!Number.isFinite(price) || price < 0) {
      throw new ValidationError('Price must be a number of 0 or more', 'price')
    }
    result.price = Math.round(price * 100) / 100
  }

  if (!partial || input.category !== undefined) {
    const category = String(input.category ?? '').trim()
    if (!category) {
      throw new ValidationError('Category is required', 'category')
    }
    result.category = category.toLowerCase()
  }

  if (!partial || input.stock !== undefined) {
    const stock = Number(input.stock)
    if (!Number.isInteger(stock) || stock < 0) {
      throw new ValidationError('Stock must be a whole number of 0 or more', 'stock')
    }
    result.stock = stock
  }

  if (input.imageUrl !== undefined) {
    const imageUrl = String(input.imageUrl ?? '').trim()
    if (imageUrl) {
      if (!IMAGE_URL_REGEX.test(imageUrl)) {
        throw new ValidationError('Image URL must be a valid http(s) URL', 'imageUrl')
      }
      if (imageUrl.length > MAX_IMAGE_URL_LENGTH) {
        throw new ValidationError(
          `Image URL must be ${MAX_IMAGE_URL_LENGTH} characters or fewer`,
          'imageUrl',
        )
      }
      if (!hasApprovedImageExtension(imageUrl)) {
        throw new ValidationError(
          'Image URL must end in an approved image format (.jpg, .jpeg, .png, .gif, .webp, .svg)',
          'imageUrl',
        )
      }
    }
    result.imageUrl = imageUrl
  }

  // Brand is optional: an empty string means "unbranded" and is filtered out
  // of the brand facet rather than rejected.
  if (input.brand !== undefined) {
    const brand = String(input.brand ?? '').trim()
    if (brand.length > MAX_BRAND_LENGTH) {
      throw new ValidationError(`Brand must be ${MAX_BRAND_LENGTH} characters or fewer`, 'brand')
    }
    result.brand = brand
  }

  return result
}

/** Loads a product and asserts the requesting merchant owns it (FR-022). */
async function findOwnedProduct(productId, merchantId) {
  assertValidId(productId)

  const product = await Product.findById(productId)
  if (!product) {
    throw new NotFoundError('Product not found')
  }

  if (product.merchantId.toString() !== String(merchantId)) {
    throw new ForbiddenError('You can only manage your own products')
  }

  return product
}

async function create(merchantId, input) {
  try {
    const fields = validateProductInput(input)
    const created = await Product.create({ ...fields, merchantId })
    return toProductResponse(created)
  } catch (error) {
    throw mapProductError(error)
  }
}

async function update(productId, merchantId, input) {
  try {
    const product = await findOwnedProduct(productId, merchantId)
    const fields = validateProductInput(input, { partial: true })

    Object.assign(product, fields)
    await product.save()

    return toProductResponse(product)
  } catch (error) {
    throw mapProductError(error)
  }
}

/** Soft-delete: flips `isActive` to false, preserving order snapshots (FR-021). */
async function softDelete(productId, merchantId) {
  try {
    const product = await findOwnedProduct(productId, merchantId)

    if (product.isActive) {
      product.isActive = false
      await product.save()
    }

    return toProductResponse(product)
  } catch (error) {
    throw mapProductError(error)
  }
}

/** Restores a soft-deleted product back into the public catalogue. */
async function restore(productId, merchantId) {
  try {
    const product = await findOwnedProduct(productId, merchantId)

    if (!product.isActive) {
      product.isActive = true
      await product.save()
    }

    return toProductResponse(product)
  } catch (error) {
    throw mapProductError(error)
  }
}

/**
 * Public catalogue listing (FR-023–FR-026). Anonymous: only `isActive`
 * products are returned, but out-of-stock ones are deliberately *kept* so
 * shoppers can still see them flagged as unavailable. An empty result is a
 * `200` with `data: []`, never an error.
 *
 * Accepts both the contract's `q`/`pageSize` names and the `keyword`/`limit`
 * aliases used by the storefront query string.
 */
async function list(query = {}) {
  try {
    const pagination = parsePagination({
      page: query.page,
      pageSize: query.pageSize ?? query.limit,
    })

    const filter = { isActive: true }

    const keyword = String(query.keyword ?? query.q ?? '').trim()
    if (keyword) {
      const pattern = new RegExp(escapeRegex(keyword), 'i')
      filter.$or = [
        { name: pattern },
        { description: pattern },
        { category: pattern },
        { brand: pattern },
      ]
    }

    const category = String(query.category ?? '').trim().toLowerCase()
    if (category) {
      filter.category = category
    }

    const brand = String(query.brand ?? '').trim()
    if (brand) {
      filter.brand = new RegExp(`^${escapeRegex(brand)}$`, 'i')
    }

    const minPrice = parsePriceBound(query.minPrice, 'minPrice')
    const maxPrice = parsePriceBound(query.maxPrice, 'maxPrice')

    if (minPrice !== null && maxPrice !== null && minPrice > maxPrice) {
      throw new ValidationError('minPrice cannot be greater than maxPrice', 'minPrice')
    }

    if (minPrice !== null || maxPrice !== null) {
      filter.price = {}
      if (minPrice !== null) filter.price.$gte = minPrice
      if (maxPrice !== null) filter.price.$lte = maxPrice
    }

    const minRating = parseMinRating(query.minRating)
    if (minRating !== null && minRating > 0) {
      filter.averageRating = { $gte: minRating }
    }

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort(resolveSort(query.sort))
        .skip(pagination.skip)
        .limit(pagination.pageSize),
      Product.countDocuments(filter),
    ])

    return buildPaginatedResponse(products.map(toPublicProductResponse), pagination, total)
  } catch (error) {
    throw mapProductError(error)
  }
}

/**
 * Public product detail. Inactive products are a `404` for everyone except
 * the authenticated owning merchant, who keeps a preview of their archived
 * listing (contracts/api.md).
 */
async function getById(productId, requester = null) {
  try {
    assertValidId(productId)

    const product = await Product.findById(productId)
    if (!product) {
      throw new NotFoundError('Product not found')
    }

    const isOwner =
      requester?.role === 'merchant' && product.merchantId.toString() === String(requester.id)

    if (!product.isActive) {
      if (!isOwner) {
        throw new NotFoundError('Product not found')
      }
      return toProductResponse(product)
    }

    return isOwner ? toProductResponse(product) : toPublicProductResponse(product)
  } catch (error) {
    throw mapProductError(error)
  }
}

/** Merchant's own products, including soft-deleted ones (contracts/api.md). */
async function listMine(merchantId, query = {}) {
  try {
    const pagination = parsePagination(query)
    const filter = { merchantId }

    const keyword = String(query.q ?? '').trim()
    if (keyword) {
      filter.name = { $regex: escapeRegex(keyword), $options: 'i' }
    }

    if (query.category) {
      filter.category = String(query.category).trim().toLowerCase()
    }

    if (query.status === 'active') filter.isActive = true
    if (query.status === 'archived') filter.isActive = false

    const [products, total] = await Promise.all([
      Product.find(filter)
        .sort({ updatedAt: -1 })
        .skip(pagination.skip)
        .limit(pagination.pageSize),
      Product.countDocuments(filter),
    ])

    return buildPaginatedResponse(products.map(toProductResponse), pagination, total)
  } catch (error) {
    throw mapProductError(error)
  }
}

/** Single product scoped to its owner — used to hydrate the edit form. */
async function getMine(productId, merchantId) {
  try {
    const product = await findOwnedProduct(productId, merchantId)
    return toProductResponse(product)
  } catch (error) {
    throw mapProductError(error)
  }
}

module.exports = {
  create,
  update,
  softDelete,
  restore,
  list,
  getById,
  listMine,
  getMine,
  toProductResponse,
  toPublicProductResponse,
  validateProductInput,
  SORT_OPTIONS,
}
