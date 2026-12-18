const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const cartService = require('../../src/services/cartService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { ConflictError, NotFoundError, ValidationError } = require('../../src/utilities/AppError')

const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })
const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })

const CART = {
  items: [
    {
      productId: 'p1',
      quantity: 2,
      name: 'Aurora Desk Lamp',
      price: 49.99,
      stock: 5,
      isAvailable: true,
      exceedsStock: false,
      lineSubtotal: 99.98,
    },
  ],
  itemCount: 1,
  totalQuantity: 2,
  total: 99.98,
  hasUnavailableItems: false,
}

describe('/api/cart integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('GET /api/cart returns the customer cart with totals', async () => {
    vi.spyOn(cartService, 'get').mockResolvedValue(CART)

    const response = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body).toEqual(CART)
    expect(cartService.get).toHaveBeenCalledWith('c1')
  })

  it('rejects an unauthenticated cart read with 401', async () => {
    const response = await request(app).get('/api/cart')
    expect(response.status).toBe(401)
  })

  it('rejects a merchant cart read with 403', async () => {
    const response = await request(app)
      .get('/api/cart')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(403)
  })

  it('POST /api/cart/items adds an item', async () => {
    vi.spyOn(cartService, 'addItem').mockResolvedValue(CART)

    const response = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ productId: 'p1', quantity: 2 })

    expect(response.status).toBe(200)
    expect(cartService.addItem).toHaveBeenCalledWith('c1', { productId: 'p1', quantity: 2 })
  })

  it('surfaces insufficient stock as 409', async () => {
    vi.spyOn(cartService, 'addItem').mockRejectedValue(
      new ConflictError('Only 1 unit(s) of Aurora Desk Lamp are available', 'INSUFFICIENT_STOCK'),
    )

    const response = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ productId: 'p1', quantity: 9 })

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('INSUFFICIENT_STOCK')
  })

  it('surfaces an invalid quantity as 400', async () => {
    vi.spyOn(cartService, 'addItem').mockRejectedValue(
      new ValidationError('Quantity must be a whole number of 1 or more', 'quantity'),
    )

    const response = await request(app)
      .post('/api/cart/items')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ productId: 'p1', quantity: 0 })

    expect(response.status).toBe(400)
    expect(response.body.error.field).toBe('quantity')
  })

  it('PATCH /api/cart/items/:productId updates a line quantity', async () => {
    vi.spyOn(cartService, 'updateItem').mockResolvedValue(CART)

    const response = await request(app)
      .patch('/api/cart/items/p1')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ quantity: 3 })

    expect(response.status).toBe(200)
    expect(cartService.updateItem).toHaveBeenCalledWith('c1', 'p1', { quantity: 3 })
  })

  it('returns 404 when the item is not in the cart', async () => {
    vi.spyOn(cartService, 'updateItem').mockRejectedValue(new NotFoundError('Item not in cart'))

    const response = await request(app)
      .patch('/api/cart/items/p9')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({ quantity: 1 })

    expect(response.status).toBe(404)
  })

  it('DELETE /api/cart/items/:productId removes a line', async () => {
    vi.spyOn(cartService, 'removeItem').mockResolvedValue({ ...CART, items: [], total: 0 })

    const response = await request(app)
      .delete('/api/cart/items/p1')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.total).toBe(0)
  })

  it('DELETE /api/cart empties the cart', async () => {
    vi.spyOn(cartService, 'clear').mockResolvedValue({
      items: [],
      itemCount: 0,
      totalQuantity: 0,
      total: 0,
      hasUnavailableItems: false,
    })

    const response = await request(app)
      .delete('/api/cart')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.items).toEqual([])
    expect(cartService.clear).toHaveBeenCalledWith('c1')
  })

  it('rejects a merchant clearing a cart with 403', async () => {
    const response = await request(app)
      .delete('/api/cart')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(403)
  })
})
