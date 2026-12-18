const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const orderService = require('../../src/services/orderService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { AppError, ForbiddenError, ValidationError } = require('../../src/utilities/AppError')

const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })
const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })

const MERCHANT_ORDER = {
  id: 'o1',
  items: [{ productId: 'p1', productName: 'Lamp', unitPrice: 50, quantity: 2, merchantId: 'm1' }],
  merchantSubtotal: 100,
  status: 'Placed',
  settableStatuses: ['Processing'],
}

describe('/api/orders merchant integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('GET /api/orders/merchant lists orders containing the merchant’s items', async () => {
    vi.spyOn(orderService, 'listForMerchant').mockResolvedValue({
      data: [MERCHANT_ORDER],
      page: 1,
      pageSize: 10,
      total: 1,
    })

    const response = await request(app)
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.data[0].merchantSubtotal).toBe(100)
    expect(orderService.listForMerchant).toHaveBeenCalledWith('m1', expect.any(Object))
  })

  it('refuses the merchant listing for a customer', async () => {
    const response = await request(app)
      .get('/api/orders/merchant')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(403)
  })

  it('PATCH /api/orders/:id/status updates the fulfilment status', async () => {
    vi.spyOn(orderService, 'updateStatus').mockResolvedValue({
      ...MERCHANT_ORDER,
      status: 'Shipped',
    })

    const response = await request(app)
      .patch('/api/orders/o1/status')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ status: 'Shipped' })

    expect(response.status).toBe(200)
    expect(response.body.status).toBe('Shipped')
    expect(orderService.updateStatus).toHaveBeenCalledWith('o1', 'm1', 'Shipped')
  })

  it('returns 400 for an unknown status value', async () => {
    vi.spyOn(orderService, 'updateStatus').mockRejectedValue(
      new ValidationError('Choose a valid order status', 'status'),
    )

    const response = await request(app)
      .patch('/api/orders/o1/status')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ status: 'Refunded' })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatchObject({ field: 'status' })
  })

  it('returns 422 INVALID_STATUS_TRANSITION for a backward status change', async () => {
    vi.spyOn(orderService, 'updateStatus').mockRejectedValue(
      new AppError('An order that is Delivered cannot be moved to Shipped', {
        statusCode: 422,
        code: 'INVALID_STATUS_TRANSITION',
      }),
    )

    const response = await request(app)
      .patch('/api/orders/o1/status')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ status: 'Shipped' })

    expect(response.status).toBe(422)
    expect(response.body.error).toMatchObject({ code: 'INVALID_STATUS_TRANSITION' })
  })

  it('returns 403 when the order holds none of the merchant’s products', async () => {
    vi.spyOn(orderService, 'updateStatus').mockRejectedValue(new ForbiddenError())

    const response = await request(app)
      .patch('/api/orders/o1/status')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ status: 'Shipped' })

    expect(response.status).toBe(403)
  })

  it('refuses a status change from a customer', async () => {
    const response = await request(app)
      .patch('/api/orders/o1/status')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ status: 'Delivered' })

    expect(response.status).toBe(403)
  })
})
