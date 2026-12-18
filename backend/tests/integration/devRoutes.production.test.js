const request = require('supertest')

// NODE_ENV must be set to 'production' before `src/app` is required anywhere
// in this file/worker, since `app.js` reads `env.nodeEnv` once at import time
// to decide whether to mount the dev-only seeding route.
process.env.NODE_ENV = 'production'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')

describe('/api/dev/seed is not mounted in production', () => {
  it('returns 404 for POST /api/dev/seed when NODE_ENV=production', async () => {
    const response = await request(app).post('/api/dev/seed')

    expect(response.status).toBe(404)
  })
})
