const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const orderService = require('../../src/services/orderService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { ConflictError, ForbiddenError } = require('../../src/utilities/AppError')

const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })
const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })

const ORDER = {
  id: 'o1',
  customerId: 'c1',
  items: [{ productId: 'p1', productName: 'Lamp', unitPrice: 50, quantity: 2 }],
  subtotal: 100,
  total: 100,
  status: 'Placed',
  isCancellable: true,
}

const BODY = {
  shippingAddress: {
    fullName: 'Ada Lovelace',
    street: '12 Analytical Way',
    city: 'London',
    state: 'Greater London',
    postalCode: 'E1 6AN',
  },
  paymentMethod: 'card',
}

describe('/api/orders customer integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('POST /api/orders places an order for the customer', async () => {
    vi.spyOn(orderService, 'placeOrder').mockResolvedValue(ORDER)

    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send(BODY)

    expect(response.status).toBe(201)
    expect(response.body).toEqual(ORDER)
    expect(orderService.placeOrder).toHaveBeenCalledWith('c1', expect.any(Object))
  })

  it('rejects an unauthenticated checkout with 401', async () => {
    const response = await request(app).post('/api/orders').send(BODY)
    expect(response.status).toBe(401)
  })

  it('rejects a merchant checkout with 403', async () => {
    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send(BODY)

    expect(response.status).toBe(403)
  })

  it('returns 409 when the cart is empty', async () => {
    vi.spyOn(orderService, 'placeOrder').mockRejectedValue(
      new ConflictError('Your cart is empty', 'EMPTY_CART'),
    )

    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send(BODY)

    expect(response.status).toBe(409)
    expect(response.body.error).toMatchObject({ code: 'EMPTY_CART' })
  })

  it('returns 409 naming the item when stock ran out mid-checkout', async () => {
    vi.spyOn(orderService, 'placeOrder').mockRejectedValue(
      new ConflictError('Lamp sold out while you were checking out', 'INSUFFICIENT_STOCK'),
    )

    const response = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send(BODY)

    expect(response.status).toBe(409)
    expect(response.body.error.message).toContain('Lamp')
  })

  it('GET /api/orders returns the paginated own-order list', async () => {
    vi.spyOn(orderService, 'listMine').mockResolvedValue({
      data: [ORDER],
      page: 1,
      pageSize: 10,
      total: 1,
    })

    const response = await request(app)
      .get('/api/orders?page=1&pageSize=10')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.data).toHaveLength(1)
  })

  it('GET /api/orders/:id returns 403 for another customer’s order', async () => {
    vi.spyOn(orderService, 'getById').mockRejectedValue(new ForbiddenError())

    const response = await request(app)
      .get('/api/orders/o1')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(403)
  })

  it('POST /api/orders/:id/cancel cancels a pre-ship order', async () => {
    vi.spyOn(orderService, 'cancel').mockResolvedValue({ ...ORDER, status: 'Cancelled' })

    const response = await request(app)
      .post('/api/orders/o1/cancel')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.status).toBe('Cancelled')
  })

  it('POST /api/orders/:id/cancel returns 409 once shipped', async () => {
    vi.spyOn(orderService, 'cancel').mockRejectedValue(
      new ConflictError('An order that is already shipped cannot be cancelled', 'NOT_CANCELLABLE'),
    )

    const response = await request(app)
      .post('/api/orders/o1/cancel')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(409)
  })
})
