const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const couponService = require('../../src/services/couponService')
const { signAuthToken } = require('../../src/utilities/jwt')
const {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} = require('../../src/utilities/AppError')

const CUSTOMER_TOKEN = signAuthToken({ id: 'c1', role: 'customer' })
const MERCHANT_TOKEN = signAuthToken({ id: 'm1', role: 'merchant' })
const CUSTOMER_AUTH = ['Bearer', CUSTOMER_TOKEN].join(' ')
const MERCHANT_AUTH = ['Bearer', MERCHANT_TOKEN].join(' ')

const COUPON = {
  id: 'co1',
  merchantId: 'm1',
  code: 'SAVE10',
  discountType: 'percentage',
  discountValue: 10,
  minOrderValue: 0,
  globalUsageLimit: null,
  perCustomerUsageLimit: null,
  globalUsageCount: 0,
  startsAt: '2026-01-01T00:00:00.000Z',
  expiresAt: '2026-12-31T00:00:00.000Z',
  isActive: true,
}

describe('/api/coupons integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('POST / creates a coupon for an authenticated merchant', async () => {
    vi.spyOn(couponService, 'create').mockResolvedValue(COUPON)

    const response = await request(app)
      .post('/api/coupons')
      .set('Authorization', MERCHANT_AUTH)
      .send({
        code: 'SAVE10',
        discountType: 'percentage',
        discountValue: 10,
        startsAt: COUPON.startsAt,
        expiresAt: COUPON.expiresAt,
      })

    expect(response.status).toBe(201)
    expect(response.body).toEqual(COUPON)
    expect(couponService.create).toHaveBeenCalledWith('m1', expect.any(Object))
  })

  it('rejects an unauthenticated create with 401', async () => {
    const response = await request(app).post('/api/coupons').send({ code: 'SAVE10' })

    expect(response.status).toBe(401)
  })

  it('rejects a customer creating a coupon with 403', async () => {
    const response = await request(app)
      .post('/api/coupons')
      .set('Authorization', CUSTOMER_AUTH)
      .send({ code: 'SAVE10' })

    expect(response.status).toBe(403)
  })

  it('surfaces a duplicate code as 409', async () => {
    vi.spyOn(couponService, 'create').mockRejectedValue(
      new ConflictError('A coupon with this code already exists', 'DUPLICATE_CODE'),
    )

    const response = await request(app)
      .post('/api/coupons')
      .set('Authorization', MERCHANT_AUTH)
      .send({ code: 'SAVE10' })

    expect(response.status).toBe(409)
    expect(response.body.error.code).toBe('DUPLICATE_CODE')
  })

  it('GET /mine returns the merchant own coupons', async () => {
    vi.spyOn(couponService, 'listMine').mockResolvedValue({
      data: [COUPON],
      page: 1,
      pageSize: 20,
      total: 1,
    })

    const response = await request(app).get('/api/coupons/mine').set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(200)
    expect(response.body.data).toEqual([COUPON])
    expect(couponService.listMine).toHaveBeenCalledWith('m1', expect.any(Object))
  })

  it('GET /:id returns 404 for an unknown coupon', async () => {
    vi.spyOn(couponService, 'getMine').mockRejectedValue(new NotFoundError('Coupon not found'))

    const response = await request(app)
      .get('/api/coupons/co9')
      .set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(404)
  })

  it('GET /:id returns 403 for a coupon owned by another merchant', async () => {
    vi.spyOn(couponService, 'getMine').mockRejectedValue(
      new ForbiddenError('You can only manage your own coupons'),
    )

    const response = await request(app)
      .get('/api/coupons/co1')
      .set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(403)
  })

  it('PATCH /:id updates an owned coupon', async () => {
    vi.spyOn(couponService, 'update').mockResolvedValue({ ...COUPON, discountValue: 15 })

    const response = await request(app)
      .patch('/api/coupons/co1')
      .set('Authorization', MERCHANT_AUTH)
      .send({ discountValue: 15 })

    expect(response.status).toBe(200)
    expect(response.body.discountValue).toBe(15)
    expect(couponService.update).toHaveBeenCalledWith('co1', 'm1', { discountValue: 15 })
  })

  it('DELETE /:id soft-deletes an owned coupon', async () => {
    vi.spyOn(couponService, 'softDelete').mockResolvedValue({ ...COUPON, isActive: false })

    const response = await request(app)
      .delete('/api/coupons/co1')
      .set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(200)
    expect(response.body.isActive).toBe(false)
  })

  it('POST /validate returns a valid outcome as 200', async () => {
    vi.spyOn(couponService, 'validateForCustomer').mockResolvedValue({
      valid: true,
      merchantId: 'm1',
      discountAmount: 20,
    })

    const response = await request(app)
      .post('/api/coupons/validate')
      .set('Authorization', CUSTOMER_AUTH)
      .send({ code: 'SAVE10' })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ valid: true, merchantId: 'm1', discountAmount: 20 })
    expect(couponService.validateForCustomer).toHaveBeenCalledWith('c1', 'SAVE10')
  })

  it('POST /validate returns a rejection reason as 200, not an HTTP error', async () => {
    vi.spyOn(couponService, 'validateForCustomer').mockResolvedValue({
      valid: false,
      reason: 'expired',
    })

    const response = await request(app)
      .post('/api/coupons/validate')
      .set('Authorization', CUSTOMER_AUTH)
      .send({ code: 'SAVE10' })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ valid: false, reason: 'expired' })
  })

  it('rejects a merchant calling /validate with 403', async () => {
    const response = await request(app)
      .post('/api/coupons/validate')
      .set('Authorization', MERCHANT_AUTH)
      .send({ code: 'SAVE10' })

    expect(response.status).toBe(403)
  })

  it('surfaces a missing code as 400', async () => {
    vi.spyOn(couponService, 'validateForCustomer').mockRejectedValue(
      new ValidationError('code is required', 'code'),
    )

    const response = await request(app)
      .post('/api/coupons/validate')
      .set('Authorization', CUSTOMER_AUTH)
      .send({})

    expect(response.status).toBe(400)
    expect(response.body.error.field).toBe('code')
  })

  it('GET /available returns the customer browsable coupons', async () => {
    const available = {
      id: 'co1',
      merchantId: 'm1',
      merchantName: 'Analytical Goods',
      code: 'SAVE10',
      discountType: 'percentage',
      discountValue: 10,
      minOrderValue: 0,
      perCustomerUsageLimit: null,
      startsAt: COUPON.startsAt,
      expiresAt: COUPON.expiresAt,
      discountAmount: 20,
    }
    vi.spyOn(couponService, 'listAvailableForCustomer').mockResolvedValue({ data: [available] })

    const response = await request(app)
      .get('/api/coupons/available')
      .set('Authorization', CUSTOMER_AUTH)

    expect(response.status).toBe(200)
    expect(response.body.data).toEqual([available])
    expect(couponService.listAvailableForCustomer).toHaveBeenCalledWith('c1')
  })

  it('rejects an unauthenticated /available request with 401', async () => {
    const response = await request(app).get('/api/coupons/available')

    expect(response.status).toBe(401)
  })

  it('rejects a merchant calling /available with 403', async () => {
    const response = await request(app)
      .get('/api/coupons/available')
      .set('Authorization', MERCHANT_AUTH)

    expect(response.status).toBe(403)
  })
})
