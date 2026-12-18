const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'
process.env.NODE_ENV = 'test'

const app = require('../../src/app')
const seedService = require('../../src/services/seedService')

const SEED_RESULT = {
  clearedCollections: ['User', 'Product'],
  merchantsCreated: 4,
  productsCreated: 20,
  merchants: [{ id: 'm1', name: 'Aarav Mehta', email: 'aarav.mehta@shopverse-demo.test' }],
  demoPassword: 'Shopverse123!',
}

describe('/api/dev/seed integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('resets and reseeds the database without requiring any Authorization header', async () => {
    const spy = vi.spyOn(seedService, 'resetAndSeed').mockResolvedValue(SEED_RESULT)

    const response = await request(app).post('/api/dev/seed')

    expect(spy).toHaveBeenCalledTimes(1)
    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      message: expect.any(String),
      merchantsCreated: 4,
      productsCreated: 20,
    })
  })

  it('propagates a thrown error to the global error handler', async () => {
    vi.spyOn(seedService, 'resetAndSeed').mockRejectedValue(new Error('DB unreachable'))

    const response = await request(app).post('/api/dev/seed')

    expect(response.status).toBe(500)
  })
})
