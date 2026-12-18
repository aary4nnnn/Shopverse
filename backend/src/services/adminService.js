const User = require('../models/User')
const Product = require('../models/Product')
const Order = require('../models/Order')
const Wallet = require('../models/Wallet')
const Review = require('../models/Review')
const logger = require('../config/logger')
const {
  AppError,
  ValidationError,
  NotFoundError,
  ForbiddenError,
} = require('../utilities/AppError')

function toAdminUserResponse(user) {
  return {
    id: user._id?.toString?.() || user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status || 'active',
    banReason: user.banReason || '',
    avatarUrl: user.avatarUrl || '',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

function mapAdminError(error) {
  if (error instanceof AppError) return error
  return new AppError('Admin operation failed')
}

/**
 * Lists platform accounts for the admin console. Admins are never listed as
 * manageable targets. An optional `role` filter narrows to merchants/customers.
 */
async function listUsers({ role } = {}) {
  try {
    const query = { role: { $ne: 'admin' } }
    if (role) {
      if (!['customer', 'merchant'].includes(role)) {
        throw new ValidationError('Role filter must be customer or merchant', 'role')
      }
      query.role = role
    }

    const users = await User.find(query).sort({ createdAt: -1 })

    // Attach a lightweight product count for merchants so the console can
    // show store size without a second round-trip.
    const merchantIds = users.filter((u) => u.role === 'merchant').map((u) => u._id)
    const counts = merchantIds.length
      ? await Product.aggregate([
          { $match: { merchantId: { $in: merchantIds } } },
          { $group: { _id: '$merchantId', count: { $sum: 1 } } },
        ])
      : []
    const countByMerchant = new Map(counts.map((c) => [c._id.toString(), c.count]))

    return users.map((user) => ({
      ...toAdminUserResponse(user),
      productCount:
        user.role === 'merchant' ? countByMerchant.get(user._id.toString()) || 0 : undefined,
    }))
  } catch (error) {
    throw mapAdminError(error)
  }
}

async function findManageableUser(userId) {
  const user = await User.findById(userId)
  if (!user) {
    throw new NotFoundError('User not found')
  }
  if (user.role === 'admin') {
    throw new ForbiddenError('Administrator accounts cannot be managed')
  }
  return user
}

/**
 * Bans an account so it can no longer authenticate. For merchants the store's
 * products are deactivated so they vanish from the storefront immediately.
 */
async function banUser(adminId, userId, { reason } = {}) {
  try {
    const user = await findManageableUser(userId)

    user.status = 'banned'
    user.banReason = String(reason || '').trim().slice(0, 500)
    await user.save()

    if (user.role === 'merchant') {
      await Product.updateMany({ merchantId: user._id }, { $set: { isActive: false } })
    }

    logger.audit('admin_ban_user', {
      adminId,
      userId: user._id.toString(),
      role: user.role,
      reason: user.banReason,
    })

    return toAdminUserResponse(user)
  } catch (error) {
    throw mapAdminError(error)
  }
}

/** Lifts a ban. Merchant products stay inactive until the merchant re-publishes. */
async function unbanUser(adminId, userId) {
  try {
    const user = await findManageableUser(userId)

    user.status = 'active'
    user.banReason = ''
    await user.save()

    logger.audit('admin_unban_user', { adminId, userId: user._id.toString(), role: user.role })

    return toAdminUserResponse(user)
  } catch (error) {
    throw mapAdminError(error)
  }
}

/**
 * Removes a merchant account. Their products are soft-deleted (deactivated)
 * rather than hard-deleted so historical order snapshots remain intact.
 */
async function removeMerchant(adminId, userId) {
  try {
    const user = await findManageableUser(userId)
    if (user.role !== 'merchant') {
      throw new ValidationError('Only merchant accounts can be removed', 'userId')
    }

    await Product.updateMany({ merchantId: user._id }, { $set: { isActive: false } })
    await user.deleteOne()

    logger.audit('admin_remove_merchant', { adminId, userId: user._id.toString() })

    return { message: 'Merchant removed', id: user._id.toString() }
  } catch (error) {
    throw mapAdminError(error)
  }
}

function toAdminProductResponse(product, merchant) {
  return {
    id: product._id.toString(),
    name: product.name,
    price: product.price,
    stock: product.stock,
    category: product.category,
    brand: product.brand || '',
    imageUrl: product.imageUrl || '',
    isActive: product.isActive,
    averageRating: product.averageRating || 0,
    createdAt: product.createdAt,
    merchant: merchant
      ? {
          id: merchant._id.toString(),
          name: merchant.name,
          email: merchant.email,
          status: merchant.status || 'active',
        }
      : null,
  }
}

/**
 * Lists every product across all merchants for admin oversight. Supports an
 * optional text `search` (name/category/brand) and a `merchantId` filter.
 */
async function listProducts({ search, merchantId } = {}) {
  try {
    const query = {}
    if (merchantId) query.merchantId = merchantId
    if (search && String(search).trim()) {
      const term = String(search).trim()
      const safe = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const rx = new RegExp(safe, 'i')
      query.$or = [{ name: rx }, { category: rx }, { brand: rx }]
    }

    const products = await Product.find(query).sort({ createdAt: -1 }).limit(500)
    const merchantIds = [...new Set(products.map((p) => p.merchantId.toString()))]
    const merchants = await User.find({ _id: { $in: merchantIds } }).select('name email status')
    const byId = new Map(merchants.map((mUser) => [mUser._id.toString(), mUser]))

    return products.map((product) =>
      toAdminProductResponse(product, byId.get(product.merchantId.toString())),
    )
  } catch (error) {
    throw mapAdminError(error)
  }
}

/**
 * Returns a full profile for a single non-admin account: the user record plus
 * their products (if a merchant) or orders, wallet and reviews (if a customer).
 */
async function getUserDetail(userId) {
  try {
    const user = await User.findById(userId)
    if (!user) {
      throw new NotFoundError('User not found')
    }
    if (user.role === 'admin') {
      throw new ForbiddenError('Administrator accounts cannot be inspected')
    }

    const detail = { ...toAdminUserResponse(user) }

    if (user.role === 'merchant') {
      const products = await Product.find({ merchantId: user._id }).sort({ createdAt: -1 })
      detail.products = products.map((product) => toAdminProductResponse(product, user))
    } else {
      const [orders, wallet, reviewCount] = await Promise.all([
        Order.find({ customerId: user._id }).sort({ createdAt: -1 }).limit(100),
        Wallet.findOne({ customerId: user._id }),
        Review.countDocuments({ customerId: user._id }),
      ])

      detail.orders = orders.map((order) => ({
        id: order._id.toString(),
        status: order.status,
        total: order.total,
        itemCount: order.items.reduce((sum, item) => sum + item.quantity, 0),
        placedAt: order.placedAt,
        createdAt: order.createdAt,
      }))
      detail.orderCount = orders.length
      detail.totalSpent = orders
        .filter((order) => order.status !== 'Cancelled')
        .reduce((sum, order) => sum + order.total, 0)
      detail.walletBalance = wallet ? wallet.balance : 0
      detail.reviewCount = reviewCount
      detail.addresses = user.addresses || []
    }

    return detail
  } catch (error) {
    throw mapAdminError(error)
  }
}

module.exports = {
  listUsers,
  banUser,
  unbanUser,
  removeMerchant,
  listProducts,
  getUserDetail,
}
