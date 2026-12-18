const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const productService = require('../../src/services/productService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { ForbiddenError, ValidationError } = require('../../src/utilities/AppError')

const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })
const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })

const PRODUCT = {
  id: 'p1',
  merchantId: 'm1',
  name: 'Aurora Desk Lamp',
  description: 'A warm, dimmable desk lamp.',
  price: 49.99,
  category: 'lighting',
  stock: 12,
  isActive: true,
}

describe('/api/products merchant integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('POST /api/products creates a product for the merchant', async () => {
    vi.spyOn(productService, 'create').mockResolvedValue(PRODUCT)

    const response = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ name: PRODUCT.name, price: 49.99 })

    expect(response.status).toBe(201)
    expect(response.body).toEqual(PRODUCT)
    expect(productService.create).toHaveBeenCalledWith('m1', expect.any(Object))
  })

  it('rejects an unauthenticated create with 401', async () => {
    const response = await request(app).post('/api/products').send({})
    expect(response.status).toBe(401)
  })

  it('rejects a customer create with 403', async () => {
    const response = await request(app)
      .post('/api/products')
      .set('Authorization', `Bearer ${CUSTOMER_TOKEN}`)
      .send({})

    expect(response.status).toBe(403)
  })

  it('GET /api/products/mine returns the paginated own-product list', async () => {
    vi.spyOn(productService, 'listMine').mockResolvedValue({
      data: [PRODUCT],
      page: 1,
      pageSize: 10,
      total: 1,
    })

    const response = await request(app)
      .get('/api/products/mine?page=1&pageSize=10')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.total).toBe(1)
    expect(productService.listMine).toHaveBeenCalledWith('m1', expect.any(Object))
  })

  it('PATCH /api/products/:id surfaces validation errors as 400', async () => {
    vi.spyOn(productService, 'update').mockRejectedValue(
      new ValidationError('Price must be a number of 0 or more', 'price'),
    )

    const response = await request(app)
      .patch('/api/products/p1')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)
      .send({ price: -5 })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'price' })
  })

  it('DELETE /api/products/:id soft-deletes and returns the archived product', async () => {
    vi.spyOn(productService, 'softDelete').mockResolvedValue({ ...PRODUCT, isActive: false })

    const response = await request(app)
      .delete('/api/products/p1')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.isActive).toBe(false)
  })

  it('DELETE /api/products/:id returns 403 when the merchant is not the owner', async () => {
    vi.spyOn(productService, 'softDelete').mockRejectedValue(new ForbiddenError())

    const response = await request(app)
      .delete('/api/products/p1')
      .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

    expect(response.status).toBe(403)
  })
})
