const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const addressService = require('../../src/services/addressService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { NotFoundError, ValidationError } = require('../../src/utilities/AppError')

const CUSTOMER_ID = '6ae34ca0250d37d4140f0001'
const TOKEN = signAuthToken({ id: CUSTOMER_ID, role: 'customer' })

const ADDRESS = {
  id: 'a1',
  label: 'Home',
  fullName: 'Ada Lovelace',
  street: '12 Analytical Way',
  city: 'London',
  state: 'Greater London',
  postalCode: 'E1 6AN',
  type: 'shipping',
  isDefault: true,
}

describe('/api/addresses integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('rejects every route without a token', async () => {
    const responses = await Promise.all([
      request(app).get('/api/addresses'),
      request(app).post('/api/addresses').send(ADDRESS),
      request(app).patch('/api/addresses/a1').send({ city: 'Bath' }),
      request(app).post('/api/addresses/a1/default'),
      request(app).delete('/api/addresses/a1'),
    ])

    responses.forEach((response) => expect(response.status).toBe(401))
  })

  it('lists the saved addresses of the authenticated user only', async () => {
    const spy = vi.spyOn(addressService, 'list').mockResolvedValue({ data: [ADDRESS] })

    const response = await request(app)
      .get('/api/addresses')
      .set('Authorization', `Bearer ${TOKEN}`)

    expect(response.status).toBe(200)
    expect(response.body.data).toHaveLength(1)
    expect(spy).toHaveBeenCalledWith(CUSTOMER_ID)
  })

  it('creates an address scoped to the caller', async () => {
    const spy = vi.spyOn(addressService, 'create').mockResolvedValue(ADDRESS)

    const response = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ ...ADDRESS, id: undefined })

    expect(response.status).toBe(201)
    expect(response.body.label).toBe('Home')
    expect(spy.mock.calls[0][0]).toBe(CUSTOMER_ID)
  })

  it('surfaces field-level validation errors in the shared envelope', async () => {
    vi.spyOn(addressService, 'create').mockRejectedValue(
      new ValidationError('city must be between 2 and 120 characters', 'city'),
    )

    const response = await request(app)
      .post('/api/addresses')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ ...ADDRESS, city: 'L' })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'city' })
  })

  it('updates, promotes and deletes an address by id', async () => {
    const update = vi.spyOn(addressService, 'update').mockResolvedValue(ADDRESS)
    const setDefault = vi.spyOn(addressService, 'setDefault').mockResolvedValue(ADDRESS)
    const remove = vi.spyOn(addressService, 'remove').mockResolvedValue({ id: 'a1', deleted: true })

    const patched = await request(app)
      .patch('/api/addresses/a1')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ city: 'Bath' })
    const promoted = await request(app)
      .post('/api/addresses/a1/default')
      .set('Authorization', `Bearer ${TOKEN}`)
    const deleted = await request(app)
      .delete('/api/addresses/a1')
      .set('Authorization', `Bearer ${TOKEN}`)

    expect(patched.status).toBe(200)
    expect(update).toHaveBeenCalledWith(CUSTOMER_ID, 'a1', { city: 'Bath' })
    expect(promoted.status).toBe(200)
    expect(setDefault).toHaveBeenCalledWith(CUSTOMER_ID, 'a1')
    expect(deleted.status).toBe(200)
    expect(remove).toHaveBeenCalledWith(CUSTOMER_ID, 'a1')
  })

  it('returns 404 for an address the user does not own', async () => {
    vi.spyOn(addressService, 'update').mockRejectedValue(new NotFoundError('Address not found'))

    const response = await request(app)
      .patch('/api/addresses/someone-elses')
      .set('Authorization', `Bearer ${TOKEN}`)
      .send({ city: 'Bath' })

    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('NOT_FOUND')
  })
})
