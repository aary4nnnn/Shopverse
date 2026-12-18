const request = require('supertest')

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const app = require('../../src/app')
const authService = require('../../src/services/authService')
const { signAuthToken } = require('../../src/utilities/jwt')
const { AuthError, ValidationError } = require('../../src/utilities/AppError')

describe('/api/auth integration', () => {
  beforeEach(() => {
    vi.restoreAllMocks()
  })

  it('GET /api/auth/security-questions returns question list', async () => {
    vi.spyOn(authService, 'getSecurityQuestions').mockResolvedValue(['Q1', 'Q2'])

    const response = await request(app).get('/api/auth/security-questions')

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ questions: ['Q1', 'Q2'] })
  })

  it('POST /api/auth/register returns created user', async () => {
    vi.spyOn(authService, 'register').mockResolvedValue({ id: 'u1', name: 'Alice' })

    const response = await request(app).post('/api/auth/register').send({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
      role: 'customer',
      securityQuestion: 'Q1',
      securityAnswer: 'A1',
    })

    expect(response.status).toBe(201)
    expect(response.body).toEqual({ id: 'u1', name: 'Alice' })
  })

  it('POST /api/auth/login returns token and user', async () => {
    vi.spyOn(authService, 'login').mockResolvedValue({ token: 'jwt', user: { id: 'u1' } })

    const response = await request(app).post('/api/auth/login').send({
      email: 'alice@example.com',
      password: 'password123',
    })

    expect(response.status).toBe(200)
    expect(response.body).toEqual({ token: 'jwt', user: { id: 'u1' } })
  })

  it('GET /api/auth/me returns own profile for authenticated token', async () => {
    const token = signAuthToken({ id: 'u1', role: 'customer' })
    vi.spyOn(authService, 'me').mockResolvedValue({ id: 'u1', email: 'alice@example.com', role: 'customer' })

    const response = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({ id: 'u1', role: 'customer' })
  })

  it('POST /api/auth/logout requires authentication', async () => {
    const response = await request(app).post('/api/auth/logout')

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('AUTH_ERROR')
  })

  it('PATCH /api/auth/me updates the signed-in profile', async () => {
    const token = signAuthToken({ id: 'u1', role: 'customer' })
    const updateSpy = vi
      .spyOn(authService, 'updateProfile')
      .mockResolvedValue({ id: 'u1', name: 'Alice B', avatarUrl: 'https://example.com/a.png' })

    const response = await request(app)
      .patch('/api/auth/me')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Alice B', avatarUrl: 'https://example.com/a.png' })

    expect(response.status).toBe(200)
    expect(updateSpy).toHaveBeenCalledWith('u1', { name: 'Alice B', avatarUrl: 'https://example.com/a.png' })
    expect(response.body).toMatchObject({ name: 'Alice B' })
  })

  it('POST /api/auth/change-password returns 400 (not 401) for a wrong current password', async () => {
    const token = signAuthToken({ id: 'u1', role: 'customer' })
    vi.spyOn(authService, 'changePassword').mockRejectedValue(
      new ValidationError('Current password is incorrect', 'currentPassword'),
    )

    const response = await request(app)
      .post('/api/auth/change-password')
      .set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'wrong', newPassword: 'newpassword1' })

    expect(response.status).toBe(400)
    expect(response.body.error).toMatchObject({ code: 'VALIDATION_ERROR', field: 'currentPassword' })
  })

  it('GET /api/auth/security-question returns question payload', async () => {
    vi.spyOn(authService, 'getSecurityQuestion').mockResolvedValue({
      securityQuestion: 'What was the name of your first pet?',
    })

    const response = await request(app)
      .get('/api/auth/security-question')
      .query({ email: 'alice@example.com' })

    expect(response.status).toBe(200)
    expect(response.body.securityQuestion).toBe('What was the name of your first pet?')
  })

  it('POST /api/auth/recover returns generic success payload', async () => {
    vi.spyOn(authService, 'recover').mockResolvedValue({
      message: 'If the details are correct, your password has been updated.',
    })

    const response = await request(app).post('/api/auth/recover').send({
      email: 'alice@example.com',
      securityAnswer: 'Fluffy',
      newPassword: 'newpassword123',
    })

    expect(response.status).toBe(200)
    expect(response.body.message).toContain('password has been updated')
  })

  it('rate-limits /api/auth/login after repeated attempts', async () => {
    vi.spyOn(authService, 'login').mockRejectedValue(new AuthError('Invalid email or password'))

    for (let index = 0; index < 10; index += 1) {
      await request(app).post('/api/auth/login').send({ email: 'e@x.com', password: 'bad' })
    }

    const response = await request(app)
      .post('/api/auth/login')
      .send({ email: 'e@x.com', password: 'bad' })

    expect(response.status).toBe(429)
    expect(response.body.error.code).toBe('RATE_LIMITED')
  })
})
