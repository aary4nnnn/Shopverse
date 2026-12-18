process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret'
process.env.MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/test'

const User = require('../../src/models/User')
const authService = require('../../src/services/authService')
const { hash, compare } = require('../../src/utilities/hash')
const { AuthError, ConflictError, ValidationError } = require('../../src/utilities/AppError')

describe('authService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('registers a user and hashes password + security answer', async () => {
    vi.spyOn(User, 'findOne').mockResolvedValue(null)
    vi.spyOn(User, 'create').mockResolvedValue({
      _id: 'u1',
      name: 'Alice',
      email: 'alice@example.com',
      role: 'customer',
      securityQuestion: 'What was the name of your first pet?',
      passwordHash: '$2b$12$abcdefghijklmnopqrstuv1234567890123456789012345',
      securityAnswerHash: '$2b$12$abcdefghijklmnopqrstuv1234567890123456789012346',
    })

    const user = await authService.register({
      name: 'Alice',
      email: 'alice@example.com',
      password: 'password123',
      role: 'customer',
      securityQuestion: 'What was the name of your first pet?',
      securityAnswer: 'Fluffy',
    })

    const createArg = User.create.mock.calls[0][0]
    expect(createArg.passwordHash).not.toBe('password123')
    expect(createArg.securityAnswerHash).not.toBe('Fluffy')
    expect(await compare('password123', createArg.passwordHash)).toBe(true)
    expect(await compare('Fluffy', createArg.securityAnswerHash)).toBe(true)
    expect(user).toMatchObject({
      id: 'u1',
      email: 'alice@example.com',
      role: 'customer',
    })
  })

  it('rejects registration with an unsupported security question', async () => {
    await expect(
      authService.register({
        name: 'Bob',
        email: 'bob@example.com',
        password: 'password123',
        role: 'merchant',
        securityQuestion: 'Unsupported question',
        securityAnswer: 'secret',
      }),
    ).rejects.toBeInstanceOf(ValidationError)
  })

  it('returns a generic auth error when login email is unknown', async () => {
    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue(null),
    })

    await expect(authService.login({ email: 'missing@example.com', password: 'password123' })).rejects
      .toMatchObject({ message: 'Invalid email or password' })
  })

  it('returns a generic auth error when login password is wrong', async () => {
    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => 'u1' },
        name: 'Alice',
        email: 'alice@example.com',
        role: 'customer',
        securityQuestion: 'What was the name of your first pet?',
        passwordHash: 'stored-hash',
      }),
    })
    await expect(authService.login({ email: 'alice@example.com', password: 'wrong' })).rejects
      .toBeInstanceOf(AuthError)
  })

  it('returns token + user on successful login', async () => {
    const passwordHash = await hash('password123')
    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: { toString: () => 'u1' },
        name: 'Alice',
        email: 'alice@example.com',
        role: 'merchant',
        securityQuestion: 'What was the name of your first pet?',
        passwordHash,
      }),
    })

    const result = await authService.login({ email: 'alice@example.com', password: 'password123' })

    expect(result.token).toEqual(expect.any(String))
    expect(result.token.length).toBeGreaterThan(10)
    expect(result).toEqual({
      user: {
        id: 'u1',
        name: 'Alice',
        email: 'alice@example.com',
        role: 'merchant',
        status: 'active',
        banReason: '',
        avatarUrl: '',
        securityQuestion: 'What was the name of your first pet?',
        createdAt: undefined,
        updatedAt: undefined,
      },
      token: result.token,
    })
  })

  it('returns neutral security question when email is unknown', async () => {
    vi.spyOn(User, 'findOne').mockResolvedValue(null)

    const response = await authService.getSecurityQuestion('unknown@example.com')

    expect(response).toEqual({
      securityQuestion: 'Please provide your account security answer.',
    })
  })

  it('returns generic conflict when recovery answer is wrong', async () => {
    vi.spyOn(User, 'findOne').mockReturnValue({
      select: vi.fn().mockResolvedValue({ securityAnswerHash: 'answer-hash' }),
    })

    await expect(
      authService.recover({
        email: 'alice@example.com',
        securityAnswer: 'wrong',
        newPassword: 'newpassword123',
      }),
    ).rejects.toBeInstanceOf(ConflictError)
  })

  it('rejects a non-http avatar URL on profile update', async () => {
    const save = vi.fn()
    vi.spyOn(User, 'findById').mockResolvedValue({ name: 'Alice', save })

    await expect(
      authService.updateProfile('u1', { avatarUrl: 'javascript:alert(1)' }),
    ).rejects.toMatchObject({ field: 'avatarUrl' })
    expect(save).not.toHaveBeenCalled()
  })

  it('reports a wrong current password as a validation error, not an auth failure', async () => {
    const save = vi.fn()
    vi.spyOn(User, 'findById').mockReturnValue({
      select: vi.fn().mockResolvedValue({
        _id: 'u1',
        passwordHash: await hash('oldpassword1'),
        save,
      }),
    })

    const error = await authService
      .changePassword('u1', { currentPassword: 'wrongpassword', newPassword: 'newpassword1' })
      .catch((err) => err)

    expect(error).toBeInstanceOf(ValidationError)
    expect(error).not.toBeInstanceOf(AuthError)
    expect(error.field).toBe('currentPassword')
    expect(save).not.toHaveBeenCalled()
  })

  it('rejects reusing the current password and hashes a new one on success', async () => {
    const user = {
      _id: 'u1',
      passwordHash: await hash('oldpassword1'),
      save: vi.fn(),
    }
    vi.spyOn(User, 'findById').mockReturnValue({ select: vi.fn().mockResolvedValue(user) })

    await expect(
      authService.changePassword('u1', { currentPassword: 'oldpassword1', newPassword: 'oldpassword1' }),
    ).rejects.toMatchObject({ field: 'newPassword' })
    expect(user.save).not.toHaveBeenCalled()

    await authService.changePassword('u1', {
      currentPassword: 'oldpassword1',
      newPassword: 'newpassword1',
    })
    expect(await compare('newpassword1', user.passwordHash)).toBe(true)
    expect(user.save).toHaveBeenCalledTimes(1)
  })
})
