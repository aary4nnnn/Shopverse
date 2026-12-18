process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Order = require('../../src/models/Order')
const Product = require('../../src/models/Product')
const cartService = require('../../src/services/cartService')
const couponService = require('../../src/services/couponService')
const walletService = require('../../src/services/walletService')
const orderService = require('../../src/services/orderService')
const { ConflictError, ForbiddenError, ValidationError } = require('../../src/utilities/AppError')

const CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const OTHER_CUSTOMER_ID = new mongoose.Types.ObjectId().toString()
const MERCHANT_ID = new mongoose.Types.ObjectId()
const PRODUCT_ID = new mongoose.Types.ObjectId()

const ADDRESS = {
  fullName: 'Ada Lovelace',
  street: '12 Analytical Way',
  city: 'London',
  state: 'Greater London',
  postalCode: 'E1 6AN',
}

function cartDoc(items = [{ productId: PRODUCT_ID, quantity: 2 }]) {
  return { customerId: CUSTOMER_ID, items, save: vi.fn().mockResolvedValue(undefined) }
}

function productDoc(overrides = {}) {
  return {
    _id: PRODUCT_ID,
    merchantId: MERCHANT_ID,
    name: 'Aurora Desk Lamp',
    price: 50,
    stock: 5,
    imageUrl: '',
    isActive: true,
    ...overrides,
  }
}

describe('orderService.placeOrder', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(walletService, 'credit').mockResolvedValue({})
  })

  it('computes the total from server-side prices and ignores client-supplied prices', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(Order, 'create').mockImplementation(async (doc) => ({ _id: 'o1', ...doc }))

    const order = await orderService.placeOrder(CUSTOMER_ID, {
      shippingAddress: ADDRESS,
      paymentMethod: 'card',
      items: [{ productId: PRODUCT_ID, unitPrice: 1 }],
      total: 1,
    })

    expect(order.subtotal).toBe(100)
    expect(order.total).toBe(100)
    expect(order.items[0].unitPrice).toBe(50)
    expect(order.status).toBe('Placed')
    expect(order.cashbackAmount).toBe(10)
    // Earned, but not paid out until delivery (FR-061).
    expect(order.cashbackCredited).toBe(false)
    expect(walletService.credit).not.toHaveBeenCalled()
  })

  it('decrements stock atomically and empties the cart', async () => {
    const cart = cartDoc()
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cart)
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    const decrement = vi
      .spyOn(Product, 'findOneAndUpdate')
      .mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(Order, 'create').mockImplementation(async (doc) => ({ _id: 'o1', ...doc }))

    await orderService.placeOrder(CUSTOMER_ID, {
      shippingAddress: ADDRESS,
      paymentMethod: 'upi',
    })

    expect(decrement).toHaveBeenCalledWith(
      { _id: PRODUCT_ID, isActive: true, stock: { $gte: 2 } },
      { $inc: { stock: -2 } },
      { new: true },
    )
    expect(cart.items).toHaveLength(0)
    expect(cart.save).toHaveBeenCalled()
  })

  it('refuses to place an order from an empty cart', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc([]))

    await expect(
      orderService.placeOrder(CUSTOMER_ID, { shippingAddress: ADDRESS, paymentMethod: 'card' }),
    ).rejects.toMatchObject({ code: 'EMPTY_CART' })
  })

  it('rejects an incomplete shipping address', async () => {
    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: { ...ADDRESS, city: '' },
        paymentMethod: 'card',
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('rejects an unsupported payment method', async () => {
    await expect(
      orderService.placeOrder(CUSTOMER_ID, { shippingAddress: ADDRESS, paymentMethod: 'cash' }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('loses the race for the last unit and restores any stock it already took', async () => {
    const secondId = new mongoose.Types.ObjectId()
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(
      cartDoc([
        { productId: PRODUCT_ID, quantity: 1 },
        { productId: secondId, quantity: 1 },
      ]),
    )
    vi.spyOn(Product, 'find').mockResolvedValue([
      productDoc({ stock: 1 }),
      productDoc({ _id: secondId, name: 'Halo Mug', stock: 1 }),
    ])
    vi.spyOn(Product, 'findOneAndUpdate')
      .mockResolvedValueOnce(productDoc({ stock: 0 }))
      // Another shopper took the last unit between the check and the write.
      .mockResolvedValueOnce(null)
    const restore = vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Order, 'create')

    await expect(
      orderService.placeOrder(CUSTOMER_ID, { shippingAddress: ADDRESS, paymentMethod: 'card' }),
    ).rejects.toMatchObject({ code: 'INSUFFICIENT_STOCK' })

    expect(Order.create).not.toHaveBeenCalled()
    expect(restore).toHaveBeenCalledWith({ _id: PRODUCT_ID }, { $inc: { stock: 1 } })
  })
})

describe('orderService.placeOrder coupon application', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    vi.spyOn(walletService, 'credit').mockResolvedValue({})
  })

  it('applies a valid coupon discount scoped to the issuing merchant', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(couponService, 'applyToOrder').mockResolvedValue({
      couponId: 'co1',
      merchantId: MERCHANT_ID.toString(),
      discountAmount: 20,
    })
    vi.spyOn(Order, 'create').mockImplementation(async (doc) => ({ _id: 'o1', ...doc }))

    const order = await orderService.placeOrder(CUSTOMER_ID, {
      shippingAddress: ADDRESS,
      paymentMethod: 'card',
      couponCode: 'save10',
    })

    expect(couponService.applyToOrder).toHaveBeenCalledWith(
      CUSTOMER_ID,
      'save10',
      expect.any(Array),
    )
    expect(order.subtotal).toBe(100)
    expect(order.discountAmount).toBe(20)
    expect(order.total).toBe(80)
    expect(order.couponCode).toBe('save10')
  })

  it('rolls back stock and releases the coupon reservation if order creation fails', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(couponService, 'applyToOrder').mockResolvedValue({
      couponId: 'co1',
      merchantId: MERCHANT_ID.toString(),
      discountAmount: 20,
    })
    const release = vi.spyOn(couponService, 'releaseUsage').mockResolvedValue(undefined)
    const restore = vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Order, 'create').mockRejectedValue(new Error('boom'))

    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: ADDRESS,
        paymentMethod: 'card',
        couponCode: 'save10',
      }),
    ).rejects.toThrow()

    expect(restore).toHaveBeenCalled()
    expect(release).toHaveBeenCalledWith('co1')
  })

  it('propagates a reason-specific coupon conflict without creating the order', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(couponService, 'applyToOrder').mockRejectedValue(
      new ConflictError('This coupon has expired', 'COUPON_EXPIRED'),
    )
    vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Order, 'create')

    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: ADDRESS,
        paymentMethod: 'card',
        couponCode: 'save10',
      }),
    ).rejects.toMatchObject({ code: 'COUPON_EXPIRED' })

    expect(Order.create).not.toHaveBeenCalled()
  })
})

describe('orderService.placeOrder wallet application', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('debits the wallet after the coupon discount and records cashback on the final total', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(couponService, 'applyToOrder').mockResolvedValue({
      couponId: 'co1',
      merchantId: MERCHANT_ID.toString(),
      discountAmount: 20,
    })
    vi.spyOn(walletService, 'debit').mockResolvedValue({ wallet: {}, transactionId: 'txn1' })
    vi.spyOn(walletService, 'credit').mockResolvedValue({})
    vi.spyOn(Order, 'create').mockImplementation(async (doc) => ({ _id: 'o1', ...doc }))

    const order = await orderService.placeOrder(CUSTOMER_ID, {
      shippingAddress: ADDRESS,
      paymentMethod: 'card',
      couponCode: 'save10',
      walletAmount: 30,
    })

    // subtotal 100 - discount 20 = 80 owed; wallet spends 30 of it.
    expect(walletService.debit).toHaveBeenCalledWith(CUSTOMER_ID, 30, {
      orderId: expect.anything(),
    })
    expect(order.walletAmountApplied).toBe(30)
    expect(order.total).toBe(50)
    expect(order.cashbackAmount).toBe(5)
    expect(order.cashbackCredited).toBe(false)
    expect(walletService.credit).not.toHaveBeenCalled()
  })

  it('caps the wallet amount applied at what is actually owed after the discount', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(walletService, 'debit').mockResolvedValue({ wallet: {}, transactionId: 'txn1' })
    vi.spyOn(walletService, 'credit').mockResolvedValue({})
    vi.spyOn(Order, 'create').mockImplementation(async (doc) => ({ _id: 'o1', ...doc }))

    const order = await orderService.placeOrder(CUSTOMER_ID, {
      shippingAddress: ADDRESS,
      paymentMethod: 'card',
      walletAmount: 1000,
    })

    expect(walletService.debit).toHaveBeenCalledWith(CUSTOMER_ID, 100, {
      orderId: expect.anything(),
    })
    expect(order.walletAmountApplied).toBe(100)
    expect(order.total).toBe(0)
  })

  it('rejects a negative walletAmount', async () => {
    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: ADDRESS,
        paymentMethod: 'card',
        walletAmount: -5,
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('propagates an insufficient-balance conflict from walletService.debit without creating the order', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(walletService, 'debit').mockRejectedValue(
      new ConflictError('Your wallet balance is not sufficient for this amount', 'WALLET_INSUFFICIENT_BALANCE'),
    )
    const restore = vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Order, 'create')

    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: ADDRESS,
        paymentMethod: 'card',
        walletAmount: 30,
      }),
    ).rejects.toMatchObject({ code: 'WALLET_INSUFFICIENT_BALANCE' })

    expect(restore).toHaveBeenCalled()
    expect(Order.create).not.toHaveBeenCalled()
  })

  it('releases the wallet debit if order creation fails afterwards', async () => {
    vi.spyOn(cartService, 'getOrCreateCart').mockResolvedValue(cartDoc())
    vi.spyOn(Product, 'find').mockResolvedValue([productDoc()])
    vi.spyOn(Product, 'findOneAndUpdate').mockResolvedValue(productDoc({ stock: 3 }))
    vi.spyOn(walletService, 'debit').mockResolvedValue({ wallet: {}, transactionId: 'txn1' })
    const release = vi.spyOn(walletService, 'releaseDebit').mockResolvedValue(undefined)
    vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    vi.spyOn(Order, 'create').mockRejectedValue(new Error('boom'))

    await expect(
      orderService.placeOrder(CUSTOMER_ID, {
        shippingAddress: ADDRESS,
        paymentMethod: 'card',
        walletAmount: 30,
      }),
    ).rejects.toThrow()

    expect(release).toHaveBeenCalledWith(CUSTOMER_ID, 30, 'txn1')
  })
})

describe('orderService.cancel', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  function orderDoc(overrides = {}) {
    return {
      _id: 'o1',
      customerId: CUSTOMER_ID,
      items: [{ productId: PRODUCT_ID, quantity: 2, unitPrice: 50, productName: 'Lamp' }],
      status: 'Placed',
      subtotal: 100,
      total: 100,
      save: vi.fn().mockResolvedValue(undefined),
      ...overrides,
    }
  }

  it('cancels a pre-ship order and restores its stock', async () => {
    const order = orderDoc()
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const restore = vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    const reverse = vi.spyOn(walletService, 'reverse')

    const result = await orderService.cancel('507f1f77bcf86cd799439011', CUSTOMER_ID)

    expect(restore).toHaveBeenCalledWith({ _id: PRODUCT_ID }, { $inc: { stock: 2 } })
    expect(result.status).toBe('Cancelled')
    expect(order.save).toHaveBeenCalled()
    expect(reverse).not.toHaveBeenCalled()
  })

  it('reverses cashback that was already credited (FR-064)', async () => {
    const order = orderDoc({ cashbackAmount: 8.5, cashbackCreditedAt: new Date() })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    const reverse = vi.spyOn(walletService, 'reverse').mockResolvedValue({})

    const result = await orderService.cancel('507f1f77bcf86cd799439011', CUSTOMER_ID)

    expect(reverse).toHaveBeenCalledWith(CUSTOMER_ID, 8.5, { orderId: order._id })
    expect(order.cashbackCreditedAt).toBeNull()
    expect(result.status).toBe('Cancelled')
  })

  it('does not reverse cashback that was never credited (undelivered order)', async () => {
    const order = orderDoc({ cashbackAmount: 8.5, cashbackCreditedAt: null })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    vi.spyOn(Product, 'updateOne').mockResolvedValue({})
    const reverse = vi.spyOn(walletService, 'reverse').mockResolvedValue({})

    const result = await orderService.cancel('507f1f77bcf86cd799439011', CUSTOMER_ID)

    expect(reverse).not.toHaveBeenCalled()
    expect(result.status).toBe('Cancelled')
  })

  it('refuses to cancel a shipped order', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ status: 'Shipped' }))

    await expect(
      orderService.cancel('507f1f77bcf86cd799439011', CUSTOMER_ID),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it('refuses to cancel another customer’s order', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ customerId: OTHER_CUSTOMER_ID }))

    await expect(
      orderService.cancel('507f1f77bcf86cd799439011', CUSTOMER_ID),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('hides another customer’s order from getById', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ customerId: OTHER_CUSTOMER_ID }))

    await expect(
      orderService.getById('507f1f77bcf86cd799439011', CUSTOMER_ID),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })
})
