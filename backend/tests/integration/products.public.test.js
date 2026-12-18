const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const productService = require('../../src/services/productService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { NotFoundError, ValidationError } = require('../../src/utilities/AppError')

const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })

/** Public projection: no `merchantId`. */
const PUBLIC_PRODUCT = {
  id: 'p1',
  name: 'Rose Gold Earrings',
  description: 'Hand-finished rose gold drop earrings.',
  price: 1299,
  category: 'accessories',
  imageUrl: 'https://cdn.example.com/earrings.png',
  stock: 7,
  isActive: true,
  averageRating: 4.5,
}

const OUT_OF_STOCK_PRODUCT = { ...PUBLIC_PRODUCT, id: 'p2', name: 'Sold Out Lamp', stock: 0 }

describe('/api/products public integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  describe('GET /api/products', () => {
    it('returns the catalogue without any authentication', async () => {
      vi.spyOn(productService, 'list').mockResolvedValue({
        data: [PUBLIC_PRODUCT],
        page: 1,
        pageSize: 12,
        total: 1,
      })

      const response = await request(app).get('/api/products')

      expect(response.status).toBe(200)
      expect(response.body.data).toHaveLength(1)
      expect(response.body).toMatchObject({ page: 1, pageSize: 12, total: 1 })
    })

    it('forwards keyword, category, price and pagination query params to the service', async () => {
      vi.spyOn(productService, 'list').mockResolvedValue({
        data: [],
        page: 1,
        pageSize: 12,
        total: 0,
      })

      const response = await request(app).get(
        '/api/products?keyword=earrings&category=Accessories&minPrice=100&maxPrice=2000&page=1&limit=12&sort=price_asc',
      )

      expect(response.status).toBe(200)
      expect(productService.list).toHaveBeenCalledWith(
        expect.objectContaining({
          keyword: 'earrings',
          category: 'Accessories',
          minPrice: '100',
          maxPrice: '2000',
          page: '1',
          limit: '12',
          sort: 'price_asc',
        }),
      )
    })

    it('returns 200 with an empty array when nothing matches', async () => {
      vi.spyOn(productService, 'list').mockResolvedValue({
        data: [],
        page: 1,
        pageSize: 12,
        total: 0,
      })

      const response = await request(app).get('/api/products?keyword=zzzzz')

      expect(response.status).toBe(200)
      expect(response.body.data).toEqual([])
      expect(response.body.total).toBe(0)
    })

    it('includes out-of-stock products in the public listing', async () => {
      vi.spyOn(productService, 'list').mockResolvedValue({
        data: [PUBLIC_PRODUCT, OUT_OF_STOCK_PRODUCT],
        page: 1,
        pageSize: 12,
        total: 2,
      })

      const response = await request(app).get('/api/products')

      expect(response.status).toBe(200)
      expect(response.body.data.map((item) => item.stock)).toEqual([7, 0])
    })

    it('never exposes merchantId to anonymous callers', async () => {
      vi.spyOn(productService, 'list').mockResolvedValue({
        data: [PUBLIC_PRODUCT],
        page: 1,
        pageSize: 12,
        total: 1,
      })

      const response = await request(app).get('/api/products')

      expect(response.body.data[0]).not.toHaveProperty('merchantId')
    })

    it('returns 400 for an invalid query param', async () => {
      vi.spyOn(productService, 'list').mockRejectedValue(
        new ValidationError('minPrice must be a number of 0 or more', 'minPrice'),
      )

      const response = await request(app).get('/api/products?minPrice=cheap')

      expect(response.status).toBe(400)
      expect(response.body.error.code).toBe('VALIDATION_ERROR')
      expect(response.body.error.field).toBe('minPrice')
    })

    it('does not collide with the merchant-only /mine route', async () => {
      const response = await request(app).get('/api/products/mine')
      expect(response.status).toBe(401)
    })
  })

  describe('GET /api/products/:id', () => {
    it('returns an active product to an anonymous visitor', async () => {
      vi.spyOn(productService, 'getById').mockResolvedValue(PUBLIC_PRODUCT)

      const response = await request(app).get('/api/products/p1')

      expect(response.status).toBe(200)
      expect(response.body).toEqual(PUBLIC_PRODUCT)
      expect(response.body).not.toHaveProperty('merchantId')
      expect(productService.getById).toHaveBeenCalledWith('p1', null)
    })

    it('returns an out-of-stock product rather than hiding it', async () => {
      vi.spyOn(productService, 'getById').mockResolvedValue(OUT_OF_STOCK_PRODUCT)

      const response = await request(app).get('/api/products/p2')

      expect(response.status).toBe(200)
      expect(response.body.stock).toBe(0)
    })

    it('returns 404 for an inactive product', async () => {
      vi.spyOn(productService, 'getById').mockRejectedValue(
        new NotFoundError('Product not found'),
      )

      const response = await request(app).get('/api/products/inactive-id')

      expect(response.status).toBe(404)
      expect(response.body.error.code).toBe('NOT_FOUND')
    })

    it('returns 404 for a malformed ObjectId', async () => {
      vi.spyOn(productService, 'getById').mockRejectedValue(
        new NotFoundError('Product not found'),
      )

      const response = await request(app).get('/api/products/not-a-valid-id')

      expect(response.status).toBe(404)
    })

    it('passes the authenticated requester through so an owner can see their archive', async () => {
      vi.spyOn(productService, 'getById').mockResolvedValue({
        ...PUBLIC_PRODUCT,
        merchantId: 'm1',
        isActive: false,
      })

      const response = await request(app)
        .get('/api/products/p1')
        .set('Authorization', `Bearer ${MERCHANT_TOKEN}`)

      expect(response.status).toBe(200)
      expect(productService.getById).toHaveBeenCalledWith(
        'p1',
        expect.objectContaining({ id: 'm1', role: 'merchant' }),
      )
    })

    it('treats a malformed token as anonymous instead of rejecting', async () => {
      vi.spyOn(productService, 'getById').mockResolvedValue(PUBLIC_PRODUCT)

      const response = await request(app)
        .get('/api/products/p1')
        .set('Authorization', 'Bearer not-a-real-token')

      expect(response.status).toBe(200)
      expect(productService.getById).toHaveBeenCalledWith('p1', null)
    })
  })
})
