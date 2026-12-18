process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const mongoose = require('mongoose')

const Order = require('../../src/models/Order')
const orderService = require('../../src/services/orderService')
const walletService = require('../../src/services/walletService')
const { ConflictError, ForbiddenError, ValidationError } = require('../../src/utilities/AppError')

const MERCHANT_ID = new mongoose.Types.ObjectId()
const OTHER_MERCHANT_ID = new mongoose.Types.ObjectId()
const ORDER_ID = '507f1f77bcf86cd799439011'

function orderDoc(overrides = {}) {
  return {
    _id: ORDER_ID,
    customerId: new mongoose.Types.ObjectId(),
    items: [
      {
        productId: new mongoose.Types.ObjectId(),
        productName: 'Aurora Desk Lamp',
        unitPrice: 50,
        quantity: 2,
        merchantId: MERCHANT_ID,
      },
      {
        productId: new mongoose.Types.ObjectId(),
        productName: 'Halo Mug',
        unitPrice: 20,
        quantity: 1,
        merchantId: OTHER_MERCHANT_ID,
      },
    ],
    status: 'Placed',
    subtotal: 120,
    total: 120,
    save: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  }
}

describe('orderService merchant view', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('shows a merchant only its own items and subtotal', async () => {
    const query = {
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([orderDoc()]),
    }
    vi.spyOn(Order, 'find').mockReturnValue(query)
    vi.spyOn(Order, 'countDocuments').mockResolvedValue(1)

    const result = await orderService.listForMerchant(MERCHANT_ID.toString())

    expect(Order.find).toHaveBeenCalledWith({ 'items.merchantId': MERCHANT_ID.toString() })
    expect(result.data[0].items).toHaveLength(1)
    expect(result.data[0].items[0].productName).toBe('Aurora Desk Lamp')
    expect(result.data[0].merchantSubtotal).toBe(100)
  })

  it('filters the merchant listing by status', async () => {
    const query = {
      sort: vi.fn().mockReturnThis(),
      skip: vi.fn().mockReturnThis(),
      limit: vi.fn().mockResolvedValue([]),
    }
    vi.spyOn(Order, 'find').mockReturnValue(query)
    vi.spyOn(Order, 'countDocuments').mockResolvedValue(0)

    await orderService.listForMerchant(MERCHANT_ID.toString(), { status: 'Shipped' })

    expect(Order.find).toHaveBeenCalledWith({
      'items.merchantId': MERCHANT_ID.toString(),
      status: 'Shipped',
    })
  })

  it('rejects a status value outside the fulfilment enum', async () => {
    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Refunded'),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('refuses a merchant with no items in the order', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc())

    await expect(
      orderService.updateStatus(ORDER_ID, new mongoose.Types.ObjectId().toString(), 'Shipped'),
    ).rejects.toBeInstanceOf(ForbiddenError)
  })

  it('advances the status one step forward', async () => {
    const forward = orderDoc()
    vi.spyOn(Order, 'findById').mockResolvedValue(forward)

    const processing = await orderService.updateStatus(
      ORDER_ID,
      MERCHANT_ID.toString(),
      'Processing',
    )
    expect(processing.status).toBe('Processing')
  })

  it('rejects a backward status change with INVALID_STATUS_TRANSITION', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ status: 'Delivered' }))

    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Shipped'),
    ).rejects.toMatchObject({ statusCode: 422, code: 'INVALID_STATUS_TRANSITION' })
  })

  it('rejects skipping a stage with INVALID_STATUS_TRANSITION', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ status: 'Placed' }))

    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Shipped'),
    ).rejects.toMatchObject({ statusCode: 422, code: 'INVALID_STATUS_TRANSITION' })
  })

  it('freezes a cancelled order', async () => {
    vi.spyOn(Order, 'findById').mockResolvedValue(orderDoc({ status: 'Cancelled' }))

    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Processing'),
    ).rejects.toBeInstanceOf(ConflictError)
  })
})

/** Cashback is earned at checkout but only paid out on delivery (FR-061a). */
describe('orderService cashback on delivery', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
    // The claim succeeds by default; individual tests override it.
    vi.spyOn(Order, 'findOneAndUpdate').mockResolvedValue({ _id: ORDER_ID })
    vi.spyOn(Order, 'updateOne').mockResolvedValue({})
  })

  it('credits the wallet when the order is marked Delivered', async () => {
    const order = orderDoc({ status: 'Shipped', cashbackAmount: 12 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const credit = vi.spyOn(walletService, 'credit').mockResolvedValue({})

    await orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered')

    expect(credit).toHaveBeenCalledWith(order.customerId, 12, {
      orderId: order._id,
      type: 'cashback_credit',
    })
    expect(order.cashbackCreditedAt).toBeInstanceOf(Date)
  })

  it('does not credit for any status short of Delivered', async () => {
    const order = orderDoc({ status: 'Processing', cashbackAmount: 12 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const credit = vi.spyOn(walletService, 'credit').mockResolvedValue({})

    await orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Shipped')

    expect(credit).not.toHaveBeenCalled()
    expect(order.cashbackCreditedAt).toBeFalsy()
  })

  it('never pays out twice when a delivered order is updated again', async () => {
    const order = orderDoc({ status: 'Shipped', cashbackAmount: 12 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const credit = vi.spyOn(walletService, 'credit').mockResolvedValue({})

    await orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered')

    // A delivered order can no longer move forward, so cashback stays paid once.
    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered'),
    ).rejects.toMatchObject({ code: 'INVALID_STATUS_TRANSITION' })

    expect(credit).toHaveBeenCalledTimes(1)
  })

  it('claims the payout atomically so a concurrent delivery cannot double-credit', async () => {
    const order = orderDoc({ status: 'Shipped', cashbackAmount: 12 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const credit = vi.spyOn(walletService, 'credit').mockResolvedValue({})
    // A racing request already claimed the payout.
    Order.findOneAndUpdate.mockResolvedValue(null)

    await orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered')

    expect(Order.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: order._id, cashbackCreditedAt: null },
      { $set: { cashbackCreditedAt: expect.any(Date) } },
    )
    expect(credit).not.toHaveBeenCalled()
  })

  it('skips the credit for an order that earned no cashback', async () => {
    const order = orderDoc({ status: 'Shipped', cashbackAmount: 0 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    const credit = vi.spyOn(walletService, 'credit').mockResolvedValue({})

    await orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered')

    expect(credit).not.toHaveBeenCalled()
    expect(Order.findOneAndUpdate).not.toHaveBeenCalled()
  })

  it('releases the claim and surfaces the error when the wallet write fails', async () => {
    const order = orderDoc({ status: 'Shipped', cashbackAmount: 12 })
    vi.spyOn(Order, 'findById').mockResolvedValue(order)
    vi.spyOn(walletService, 'credit').mockRejectedValue(new Error('wallet down'))

    await expect(
      orderService.updateStatus(ORDER_ID, MERCHANT_ID.toString(), 'Delivered'),
    ).rejects.toThrow()

    // Claim released so the merchant can retry; status not persisted either.
    expect(Order.updateOne).toHaveBeenCalledWith(
      { _id: order._id },
      { $set: { cashbackCreditedAt: null } },
    )
    expect(order.cashbackCreditedAt).toBeFalsy()
    expect(order.save).not.toHaveBeenCalled()
  })
})
