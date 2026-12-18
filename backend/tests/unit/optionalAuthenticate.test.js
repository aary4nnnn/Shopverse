process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const optionalAuthenticate = require('../../src/middleware/optionalAuthenticate')
const { signAuthToken } = require('../../src/utilities/jwt')

function runMiddleware(req) {
  let nextCalled = false
  optionalAuthenticate(req, {}, () => {
    nextCalled = true
  })
  return nextCalled
}

describe('optionalAuthenticate', () => {
  it('attaches req.user and calls next() when a valid bearer token is present', () => {
    const token = signAuthToken({ id: 'user-1', role: 'merchant' })
    const req = { headers: { authorization: `Bearer ${token}` } }

    const nextCalled = runMiddleware(req)

    expect(nextCalled).toBe(true)
    expect(req.user).toMatchObject({ id: 'user-1', role: 'merchant' })
  })

  it('leaves req.user undefined and calls next() when no Authorization header is present', () => {
    const req = { headers: {} }

    const nextCalled = runMiddleware(req)

    expect(nextCalled).toBe(true)
    expect(req.user).toBeUndefined()
  })

  it('leaves req.user undefined and calls next() (does not throw) when the token is invalid', () => {
    const req = { headers: { authorization: 'Bearer not-a-real-token' } }

    const nextCalled = runMiddleware(req)

    expect(nextCalled).toBe(true)
    expect(req.user).toBeUndefined()
  })

  it('leaves req.user undefined and calls next() when the Authorization scheme is not Bearer', () => {
    const req = { headers: { authorization: 'Basic dXNlcjpwYXNz' } }

    const nextCalled = runMiddleware(req)

    expect(nextCalled).toBe(true)
    expect(req.user).toBeUndefined()
  })
})
