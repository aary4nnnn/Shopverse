const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const walletService = require('../../src/services/walletService')
const orderService = require('../../src/services/orderService')
const { signAuthToken } = require('../../src/utilities/jwt')

const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })
const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })
const CUSTOMER_AUTH = ['Bearer', CUSTOMER_TOKEN].join(' ')
const MERCHANT_AUTH = ['Bearer', MERCHANT_TOKEN].join(' ')

const WALLET = {
  balance: 42.5,
  transactions: [
    { id: 't1', type: 'cashback_credit', amount: 10, orderId: 'o1', createdAt: '2026-01-02T00:00:00.000Z' },
  ],
}

describe('/api/wallet integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('GET / returns the balance and history for the owning customer', async () => {
    vi.spyOn(walletService, 'getForCustomer').mockResolvedValue(WALLET)

    const response = await request(app).get('/api/wallet').set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(response.body).toEqual(WALLET)
    expect(walletService.getForCustomer).toHaveBeenCalledWith('c1')
  })

  it('rejects an unauthenticated request with 401', async () => {
    const response = await request(app).get('/api/wallet')
    expect(response.status).toBe(401)
  })

  it('rejects a merchant with 403 (FR-066)', async () => {
    const response = await request(app).get('/api/wallet').set('Authorization', MERCHANT_AUTH)
    expect(response.status).toBe(403)
  })
})

describe('wallet-aware checkout and cancellation', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  const CHECKOUT_BODY = {
    shippingAddress: {
      fullName: 'Ada Lovelace',
      street: '12 Analytical Way',
      city: 'London',
      state: 'Greater London',
      postalCode: 'E1 6AN',
    },
    paymentMethod: 'card',
  }

  it('POST /api/orders forwards walletAmount and couponCode to orderService', async () => {
    const order = {
      id: 'o1',
      customerId: 'c1',
      couponCode: 'SAVE10',
      discountAmount: 10,
      walletAmountApplied: 5,
      cashbackAmount: 8.5,
      subtotal: 100,
      total: 85,
      status: 'Placed',
    }
    vi.spyOn(orderService, 'placeOrder').mockResolvedValue(order)

    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', CUSTOMER_AUTH)
      .send({ ...CHECKOUT_BODY, couponCode: 'SAVE10', walletAmount: 5 })

    expect(response.status).toBe(201)
    expect(response.body).toEqual(order)
    expect(orderService.placeOrder).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ couponCode: 'SAVE10', walletAmount: 5 }),
    )
  })

  it('POST /api/orders/:id/cancel reverses cashback via orderService.cancel', async () => {
    const cancelled = {
      id: 'o1',
      customerId: 'c1',
      cashbackAmount: 8.5,
      status: 'Cancelled',
    }
    vi.spyOn(orderService, 'cancel').mockResolvedValue(cancelled)

    const response = await request(app)
      .post('/api/orders/o1/cancel')
      .set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(response.body).toEqual(cancelled)
    expect(orderService.cancel).toHaveBeenCalledWith('o1', 'c1')
  })
})
