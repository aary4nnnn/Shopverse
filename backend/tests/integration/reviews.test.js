const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const reviewService = require('../../src/services/reviewService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { ConflictError, ForbiddenError, NotFoundError, ValidationError } = require(
  '../../src/utilities/AppError',
)

const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })
const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })
const CUSTOMER_AUTH = ['Bearer', CUSTOMER_TOKEN].join(' ')
const MERCHANT_AUTH = ['Bearer', MERCHANT_TOKEN].join(' ')
const PRODUCT_ID = 'p1'

const REVIEW_LIST = {
  data: [
    {
      id: 'r1',
      productId: PRODUCT_ID,
      customerId: 'c1',
      rating: 4,
      comment: 'Great product.',
    },
  ],
  total: 1,
  averageRating: 4,
}

describe('/api/products/:productId/reviews integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('GET / returns reviews and the average rating without auth', async () => {
    vi.spyOn(reviewService, 'list').mockResolvedValue(REVIEW_LIST)

    const response = await request(app).get(`/api/products/${PRODUCT_ID}/reviews`)

    expect(response.status).toBe(200)
    expect(response.body).toEqual(REVIEW_LIST)
    expect(reviewService.list).toHaveBeenCalledWith(PRODUCT_ID)
  })

  it('returns 404 when the product does not exist', async () => {
    vi.spyOn(reviewService, 'list').mockRejectedValue(new NotFoundError('Product not found'))

    const response = await request(app).get(`/api/products/${PRODUCT_ID}/reviews`)

    expect(response.status).toBe(404)
  })

  it('POST / creates a review for an authenticated customer', async () => {
    vi.spyOn(reviewService, 'create').mockResolvedValue({
      id: 'r1',
      productId: PRODUCT_ID,
      customerId: 'c1',
      rating: 5,
      comment: 'Loved it.',
    })

    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 5, comment: 'Loved it.' })

    expect(response.status).toBe(201)
    expect(reviewService.create).toHaveBeenCalledWith(PRODUCT_ID, 'c1', {
      rating: 5,
      comment: 'Loved it.',
    })
  })

  it('rejects an unauthenticated review with 401', async () => {
    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .send({ rating: 5 })

    expect(response.status).toBe(401)
  })

  it('rejects a merchant posting a review with 403', async () => {
    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .set('Authorization', MERCHANT_AUTH)
      .send({ rating: 5 })

    expect(response.status).toBe(403)
  })

  it('surfaces a non-purchaser as 403', async () => {
    vi.spyOn(reviewService, 'create').mockRejectedValue(
      new ForbiddenError('You can only review a product from a delivered order'),
    )

    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 5 })

    expect(response.status).toBe(403)
  })

  it('surfaces a duplicate review as 409', async () => {
    vi.spyOn(reviewService, 'create').mockRejectedValue(
      new ConflictError('You have already reviewed this product', 'DUPLICATE_REVIEW'),
    )

    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 5 })

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('DUPLICATE_REVIEW')
  })

  it('surfaces an invalid rating as 400', async () => {
    vi.spyOn(reviewService, 'create').mockRejectedValue(
      new ValidationError('Rating must be a whole number from 1 to 5', 'rating'),
    )

    const response = await request(app)
      .post(`/api/products/${PRODUCT_ID}/reviews`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 0 })

    expect(response.status).toBe(400)
    expect(response.body.error.field).toBe('rating')
  })

  it('PATCH /:reviewId updates the requester own review', async () => {
    vi.spyOn(reviewService, 'update').mockResolvedValue({
      id: 'r1',
      productId: PRODUCT_ID,
      customerId: 'c1',
      rating: 3,
      comment: 'Updated.',
    })

    const response = await request(app)
      .patch(`/api/products/${PRODUCT_ID}/reviews/r1`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 3, comment: 'Updated.' })

    expect(response.status).toBe(200)
    expect(reviewService.update).toHaveBeenCalledWith('r1', 'c1', {
      rating: 3,
      comment: 'Updated.',
    })
  })

  it('refuses to update someone else review with 403', async () => {
    vi.spyOn(reviewService, 'update').mockRejectedValue(
      new ForbiddenError('You can only manage your own review'),
    )

    const response = await request(app)
      .patch(`/api/products/${PRODUCT_ID}/reviews/r9`)
      .set('Authorization', CUSTOMER_AUTH)
      .send({ rating: 1 })

    expect(response.status).toBe(403)
  })

  it('DELETE /:reviewId removes the requester own review', async () => {
    vi.spyOn(reviewService, 'remove').mockResolvedValue({ success: true })

    const response = await request(app)
      .delete(`/api/products/${PRODUCT_ID}/reviews/r1`)
      .set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(reviewService.remove).toHaveBeenCalledWith('r1', 'c1')
  })
})

describe('/api/reviews/mine integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  const MY_REVIEW = {
    id: 'r1',
    productId: PRODUCT_ID,
    customerId: 'c1',
    rating: 4,
    comment: 'Solid lamp.',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    product: { id: PRODUCT_ID, name: 'Aurora Desk Lamp', imageUrl: '' },
  }

  it('returns the signed-in customer own reviews', async () => {
    vi.spyOn(reviewService, 'listForCustomer').mockResolvedValue({
      data: [MY_REVIEW],
      page: 1,
      pageSize: 20,
      total: 1,
    })

    const response = await request(app)
      .get('/api/reviews/mine')
      .set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(response.body.data).toEqual([MY_REVIEW])
    expect(reviewService.listForCustomer).toHaveBeenCalledWith('c1', expect.any(Object))
  })

  it('forwards pagination query params', async () => {
    vi.spyOn(reviewService, 'listForCustomer').mockResolvedValue({
      data: [],
      page: 2,
      pageSize: 5,
      total: 0,
    })

    const response = await request(app)
      .get('/api/reviews/mine?page=2&pageSize=5')
      .set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(reviewService.listForCustomer).toHaveBeenCalledWith(
      'c1',
      expect.objectContaining({ page: '2', pageSize: '5' }),
    )
  })

  it('rejects an unauthenticated request with 401', async () => {
    const response = await request(app).get('/api/reviews/mine')

    expect(response.status).toBe(401)
  })

  it('rejects a merchant with 403', async () => {
    const response = await request(app)
      .get('/api/reviews/mine')
      .set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(403)
  })
})
