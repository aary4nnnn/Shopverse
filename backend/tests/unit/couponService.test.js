process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Coupon = require('../../src/models/Coupon')
const Order = require('../../src/models/Order')
const Product = require('../../src/models/Product')
const User = require('../../src/models/User')
const cartService = require('../../src/services/cartService')
const couponService = require('../../src/services/couponService')
const {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} = require('../../src/utilities/AppError')

const MERCHANT_ID = new mongoose.Types.ObjectId().toString()
const OTHER_MERCHANT_ID = new mongoose.Types.ObjectId().toString()
const CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const COUPON_ID = new mongoose.Types.ObjectId().toString()
const PRODUCT_ID = new mongoose.Types.ObjectId()

const NOW = new Date('2026-06-15T00:00:00Z')
const STARTS_AT = new Date('2026-06-01T00:00:00Z')
const EXPIRES_AT = new Date('2026-07-01T00:00:00Z')

function couponDoc(overrides = {}) {
  return {
    _id: new mongoose.Types.ObjectId(COUPON_ID),
    merchantId: new mongoose.Types.ObjectId(MERCHANT_ID),
    code: 'SAVE10',
    discountType: 'percentage',
    discountValue: 10,
    minOrderValue: 0,
    globalUsageLimit: null,
    perCustomerUsageLimit: null,
    globalUsageCount: 0,
    startsAt: STARTS_AT,
    expiresAt: EXPIRES_AT,
    isActive: true,
    isVisible: true,
    save: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

function cartDoc(items = [{ productId: PRODUCT_ID, quantity: 2 }]) {
  return { customerId: CUSTOMER_ID, items }
}

function productDoc(overrides = {}) {
  return {
    _id: PRODUCT_ID,
    merchantId: new mongoose.Types.ObjectId(MERCHANT_ID),
    price: 100,
    isActive: true,
    ...overrides,
  }
}

const VALID_INPUT = {
  code: 'save10',
  discountType: 'percentage',
  discountValue: 10,
  startsAt: STARTS_AT.toISOString(),
  expiresAt: EXPIRES_AT.toISOString(),
}

describe('couponService', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.useFakeTimers()
    vi.setSystemTime(NOW)
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  describe('create', () => {
    it('creates a coupon owned by the requesting merchant', async () => {
      vi.spyOn(Coupon, 'create').mockImplementation(async (doc) => couponDoc(doc))

      const coupon = await couponService.create(MERCHANT_ID, VALID_INPUT)

      expect(coupon.code).toBe('SAVE10')
      expect(coupon.merchantId).toBe(MERCHANT_ID)
    })

    it('rejects an invalid discount type', async () => {
      await expect(
        couponService.create(MERCHANT_ID, { ...VALID_INPUT, discountType: 'bogo' }),
      ).rejects.toBeInstanceOf(ValidationError)
    })

    it('rejects expiresAt before startsAt', async () => {
      await expect(
        couponService.create(MERCHANT_ID, {
          ...VALID_INPUT,
          startsAt: EXPIRES_AT.toISOString(),
          expiresAt: STARTS_AT.toISOString(),
        }),
      ).rejects.toBeInstanceOf(ValidationError)
    })

    it('translates a duplicate code into a 409', async () => {
      vi.spyOn(Coupon, 'create').mockRejectedValue({ code: 11000 })

      await expect(couponService.create(MERCHANT_ID, VALID_INPUT)).rejects.toBeInstanceOf(
        ConflictError,
      )
    })
  })

  describe('getMine / update / softDelete', () => {
    it('refuses access to a coupon owned by another merchant', async () => {
      vi.spyOn(Coupon, 'findById').mockResolvedValue(couponDoc())

      await expect(
        couponService.getMine(COUPON_ID, OTHER_MERCHANT_ID),
      ).rejects.toBeInstanceOf(ForbiddenError)
    })

    it('returns 404 for an unknown coupon', async () => {
      vi.spyOn(Coupon, 'findById').mockResolvedValue(null)

      await expect(couponService.getMine(COUPON_ID, MERCHANT_ID)).rejects.toBeInstanceOf(
        NotFoundError,
      )
    })

    it('updates a field on an owned coupon', async () => {
      const doc = couponDoc()
      vi.spyOn(Coupon, 'findById').mockResolvedValue(doc)

      const updated = await couponService.update(COUPON_ID, MERCHANT_ID, { discountValue: 15 })

      expect(updated.discountValue).toBe(15)
      expect(doc.save).toHaveBeenCalled()
    })

    it('soft-deletes an owned coupon', async () => {
      const doc = couponDoc()
      vi.spyOn(Coupon, 'findById').mockResolvedValue(doc)

      const result = await couponService.softDelete(COUPON_ID, MERCHANT_ID)

      expect(result.isActive).toBe(false)
      expect(doc.save).toHaveBeenCalled()
    })
  })

  describe('validateForCustomer', () => {
    beforeEach(() => {
      vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
      vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    })

    it('reports an unknown code as invalid', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(null)

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'NOPE')

      expect(result).toEqual({ valid: false, reason: 'invalid' })
    })

    it('reports a deactivated coupon as not_active', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc({ isActive: false }))

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'not_active' })
    })

    it('reports a coupon before its start date as not_active', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(
        couponDoc({ startsAt: new Date('2026-12-01T00:00:00Z') }),
      )

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'not_active' })
    })

    it('reports an expired coupon', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(
        couponDoc({ expiresAt: new Date('2026-01-01T00:00:00Z') }),
      )

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'expired' })
    })

    it('reports minimum_not_met when the merchant-scoped subtotal is below the minimum', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc({ minOrderValue: 500 }))

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'minimum_not_met' })
    })

    it('reports minimum_not_met when the cart has no items from the issuing merchant', async () => {
      Product.find.mockResolvedValue([productDoc({ merchantId: new mongoose.Types.ObjectId(OTHER_MERCHANT_ID) })])
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc())

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'minimum_not_met' })
    })

    it('reports limit_reached once the global usage cap is hit', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(
        couponDoc({ globalUsageLimit: 1, globalUsageCount: 1 }),
      )

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'limit_reached' })
    })

    it('reports limit_reached once the per-customer usage cap is hit', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc({ perCustomerUsageLimit: 1 }))
      vi.spyOn(Order, 'countDocuments').mockResolvedValue(1)

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: false, reason: 'limit_reached' })
    })

    it('computes a percentage discount scoped to the issuing merchant', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc())

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: true, merchantId: MERCHANT_ID, discountAmount: 20 })
    })

    it('caps a fixed discount at the merchant-scoped subtotal', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(
        couponDoc({ discountType: 'fixed', discountValue: 500 }),
      )

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: true, merchantId: MERCHANT_ID, discountAmount: 200 })
    })
  })

  describe('visibility', () => {
    it('defaults a new coupon to visible', async () => {
      vi.spyOn(Coupon, 'create').mockImplementation(async (doc) => couponDoc(doc))

      const coupon = await couponService.create(MERCHANT_ID, VALID_INPUT)

      expect(coupon.isVisible).toBe(true)
    })

    it('creates a hidden coupon when isVisible is false', async () => {
      vi.spyOn(Coupon, 'create').mockImplementation(async (doc) => couponDoc(doc))

      const coupon = await couponService.create(MERCHANT_ID, { ...VALID_INPUT, isVisible: false })

      expect(coupon.isVisible).toBe(false)
    })

    it('toggles visibility on an owned coupon without touching validity', async () => {
      const doc = couponDoc()
      vi.spyOn(Coupon, 'findById').mockResolvedValue(doc)

      const updated = await couponService.update(COUPON_ID, MERCHANT_ID, { isVisible: false })

      expect(updated.isVisible).toBe(false)
      expect(updated.isActive).toBe(true)
    })

    it('rejects a non-boolean isVisible', async () => {
      await expect(
        couponService.create(MERCHANT_ID, { ...VALID_INPUT, isVisible: 'maybe' }),
      ).rejects.toBeInstanceOf(ValidationError)
    })

    it('still validates a hidden coupon entered manually', async () => {
      vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
      vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc({ isVisible: false }))

      const result = await couponService.validateForCustomer(CUSTOMER_ID, 'SAVE10')

      expect(result).toEqual({ valid: true, merchantId: MERCHANT_ID, discountAmount: 20 })
    })
  })

  describe('listAvailableForCustomer', () => {
    beforeEach(() => {
      vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
      vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
      vi.spyOn(User, 'find').mockReturnValue({
        select: vi
          .fn()
          .mockResolvedValue([
            { _id: new mongoose.Types.ObjectId(MERCHANT_ID), name: 'Analytical Goods' },
          ]),
      })
    })

    it('only queries visible, active, in-window coupons for merchants in the cart', async () => {
      const find = vi.spyOn(Coupon, 'find').mockResolvedValue([couponDoc()])

      const result = await couponService.listAvailableForCustomer(CUSTOMER_ID)

      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({
          isVisible: { $ne: false },
          isActive: true,
          merchantId: { $in: [MERCHANT_ID] },
        }),
      )
      expect(result.data).toHaveLength(1)
      expect(result.data[0]).toMatchObject({
        code: 'SAVE10',
        discountAmount: 20,
        merchantName: 'Analytical Goods',
      })
    })

    it('never exposes merchant-internal bookkeeping', async () => {
      vi.spyOn(Coupon, 'find').mockResolvedValue([couponDoc()])

      const { data } = await couponService.listAvailableForCustomer(CUSTOMER_ID)

      expect(data[0]).not.toHaveProperty('globalUsageCount')
      expect(data[0]).not.toHaveProperty('globalUsageLimit')
      expect(data[0]).not.toHaveProperty('isVisible')
    })

    it('drops visible coupons that fail the same validation rules', async () => {
      vi.spyOn(Coupon, 'find').mockResolvedValue([couponDoc({ minOrderValue: 500 })])

      const result = await couponService.listAvailableForCustomer(CUSTOMER_ID)

      expect(result.data).toEqual([])
    })

    it('returns nothing for an empty cart without querying coupons', async () => {
      cartService.getOrCreateCart.mockResolvedValue(cartDoc([]))
      Product.find.mockResolvedValue([])
      const find = vi.spyOn(Coupon, 'find')

      const result = await couponService.listAvailableForCustomer(CUSTOMER_ID)

      expect(result).toEqual({ data: [] })
      expect(find).not.toHaveBeenCalled()
    })

    it('orders the largest saving first', async () => {
      vi.spyOn(Coupon, 'find').mockResolvedValue([
        couponDoc(),
        couponDoc({ _id: new mongoose.Types.ObjectId(), code: 'SAVE25', discountValue: 25 }),
      ])

      const { data } = await couponService.listAvailableForCustomer(CUSTOMER_ID)

      expect(data.map((coupon) => coupon.code)).toEqual(['SAVE25', 'SAVE10'])
    })
  })

  describe('applyToOrder', () => {
    const lines = [{ productId: PRODUCT_ID, merchantId: new mongoose.Types.ObjectId(MERCHANT_ID), unitPrice: 100, quantity: 2 }]

    it('reserves one use and returns the discount for a valid coupon', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(couponDoc())
      const reserve = vi
        .spyOn(Coupon, 'findOneAndUpdate')
        .mockResolvedValue(couponDoc({ globalUsageCount: 1 }))

      const result = await couponService.applyToOrder(CUSTOMER_ID, 'save10', lines)

      expect(reserve).toHaveBeenCalled()
      expect(result).toMatchObject({ merchantId: MERCHANT_ID, discountAmount: 20 })
    })

    it('throws a reason-specific conflict for an invalid code', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(null)

      await expect(
        couponService.applyToOrder(CUSTOMER_ID, 'NOPE', lines),
      ).rejects.toMatchObject({ code: 'COUPON_INVALID' })
    })

    it('throws limit_reached when a concurrent checkout wins the last reservation', async () => {
      vi.spyOn(Coupon, 'findOne').mockResolvedValue(
        couponDoc({ globalUsageLimit: 1, globalUsageCount: 0 }),
      )
      vi.spyOn(Coupon, 'findOneAndUpdate').mockResolvedValue(null)

      await expect(
        couponService.applyToOrder(CUSTOMER_ID, 'save10', lines),
      ).rejects.toMatchObject({ code: 'COUPON_LIMIT_REACHED' })
    })
  })
})
