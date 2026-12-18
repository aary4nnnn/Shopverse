const User = require('../models/User')
const SECURITY_QUESTIONS = require('../config/securityQuestions')
const { hash, compare } = require('../utilities/hash')
const { signAuthToken } = require('../utilities/jwt')
const logger = require('../config/logger')
const {
  AppError,
  ValidationError,
  AuthError,
  ForbiddenError,
  NotFoundError,
  ConflictError,
} = require('../utilities/AppError')

const VALID_ROLES = ['customer', 'merchant']
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const GENERIC_INVALID_CREDENTIALS = 'Invalid email or password'
const GENERIC_RECOVERY_FAILURE = 'Recovery failed'
const GENERIC_RECOVERY_SUCCESS =
  'If the details are correct, your password has been updated.'
const GENERIC_SECURITY_QUESTION = 'Please provide your account security answer.'

function normalizeEmail(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
}

function toUserResponse(user) {
  return {
    id: user._id?.toString?.() || user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    status: user.status || 'active',
    banReason: user.banReason || '',
    avatarUrl: user.avatarUrl || '',
    securityQuestion: user.securityQuestion,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  }
}

const NAME_MIN_LENGTH = 2
const NAME_MAX_LENGTH = 60
const AVATAR_URL_MAX_LENGTH = 500

function validateAvatarUrl(value) {
  const avatarUrl = String(value ?? '').trim()
  if (!avatarUrl) return ''

  let parsed
  try {
    parsed = new URL(avatarUrl)
  } catch {
    throw new ValidationError('Avatar URL must be a valid http or https URL', 'avatarUrl')
  }

  if (!['http:', 'https:'].includes(parsed.protocol) || avatarUrl.length > AVATAR_URL_MAX_LENGTH) {
    throw new ValidationError('Avatar URL must be a valid http or https URL', 'avatarUrl')
  }

  return avatarUrl
}

function mapAuthError(error) {
  if (error instanceof AppError) {
    return error
  }

  if (error?.code === 11000) {
    return new ConflictError('Email already in use', 'EMAIL_IN_USE')
  }

  return new AppError('Authentication operation failed')
}

async function getSecurityQuestions() {
  try {
    return [...SECURITY_QUESTIONS]
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function register({ name, email, password, role, securityQuestion, securityAnswer }) {
  try {
    if (!name || String(name).trim().length < 2) {
      throw new ValidationError('Name must be at least 2 characters', 'name')
    }

    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) {
      throw new ValidationError('Email is required', 'email')
    }

    if (!password || String(password).length < 8) {
      throw new ValidationError('Password must be at least 8 characters', 'password')
    }

    if (!VALID_ROLES.includes(role)) {
      throw new ValidationError('Role must be customer or merchant', 'role')
    }

    if (!SECURITY_QUESTIONS.includes(securityQuestion)) {
      throw new ValidationError('Invalid security question selection', 'securityQuestion')
    }

    if (!securityAnswer || String(securityAnswer).trim().length < 2) {
      throw new ValidationError('Security answer is required', 'securityAnswer')
    }

    const existingUser = await User.findOne({ email: normalizedEmail })
    if (existingUser) {
      throw new ConflictError('Email already in use', 'EMAIL_IN_USE')
    }

    const passwordHash = await hash(password)
    const securityAnswerHash = await hash(securityAnswer.trim())

    const created = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      passwordHash,
      role,
      securityQuestion,
      securityAnswerHash,
    })

    logger.audit('registration', {
      userId: created._id?.toString?.() || created.id,
      email: normalizedEmail,
      role,
    })

    return toUserResponse(created)
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function login({ email, password }) {
  try {
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail || !password) {
      logger.audit('login_failure', { email: normalizedEmail })
      throw new AuthError(GENERIC_INVALID_CREDENTIALS)
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+passwordHash')
    if (!user) {
      logger.audit('login_failure', { email: normalizedEmail })
      throw new AuthError(GENERIC_INVALID_CREDENTIALS)
    }

    const passwordMatches = await compare(password, user.passwordHash)
    if (!passwordMatches) {
      logger.audit('login_failure', {
        email: normalizedEmail,
        userId: user._id?.toString?.() || user.id,
      })
      throw new AuthError(GENERIC_INVALID_CREDENTIALS)
    }

    if (user.status === 'banned') {
      logger.audit('login_blocked_banned', {
        userId: user._id?.toString?.() || user.id,
        email: normalizedEmail,
      })
      throw new ForbiddenError(
        user.banReason
          ? `Your account has been banned: ${user.banReason}`
          : 'Your account has been banned. Please contact support.',
      )
    }

    const token = signAuthToken({ id: user._id.toString(), role: user.role })

    logger.audit('login_success', { userId: user._id?.toString?.() || user.id, email: normalizedEmail })

    return {
      user: toUserResponse(user),
      token,
    }
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function me(userId) {
  try {
    if (!userId) {
      throw new AuthError('Authentication required')
    }

    const user = await User.findById(userId)
    if (!user) {
      throw new NotFoundError('User not found')
    }

    return toUserResponse(user)
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function logout() {
  return { message: 'Logged out successfully' }
}

async function updateProfile(userId, input = {}) {
  try {
    if (!userId) {
      throw new AuthError('Authentication required')
    }

    const user = await User.findById(userId)
    if (!user) {
      throw new NotFoundError('User not found')
    }

    if (input.name !== undefined) {
      const name = String(input.name ?? '').trim()
      if (name.length < NAME_MIN_LENGTH || name.length > NAME_MAX_LENGTH) {
        throw new ValidationError(
          `Name must be between ${NAME_MIN_LENGTH} and ${NAME_MAX_LENGTH} characters`,
          'name',
        )
      }
      user.name = name
    }

    if (input.avatarUrl !== undefined) {
      user.avatarUrl = validateAvatarUrl(input.avatarUrl)
    }

    // Changing the email is a sensitive action, so require the account password
    // to confirm the request and enforce the unique-email constraint.
    if (input.email !== undefined) {
      const newEmail = normalizeEmail(input.email)
      if (!newEmail || !EMAIL_REGEX.test(newEmail)) {
        throw new ValidationError('A valid email is required', 'email')
      }

      if (newEmail !== user.email) {
        if (!input.currentPassword) {
          throw new ValidationError(
            'Enter your current password to change your email',
            'currentPassword',
          )
        }

        const userWithHash = await User.findById(userId).select('+passwordHash')
        const passwordMatches = await compare(input.currentPassword, userWithHash.passwordHash)
        if (!passwordMatches) {
          throw new ValidationError('Current password is incorrect', 'currentPassword')
        }

        const existing = await User.findOne({ email: newEmail })
        if (existing && existing._id.toString() !== userId.toString()) {
          throw new ConflictError('Email already in use', 'EMAIL_IN_USE')
        }

        user.email = newEmail
        logger.audit('email_change_success', { userId: user._id.toString(), email: newEmail })
      }
    }

    await user.save()
    return toUserResponse(user)
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function changePassword(userId, { currentPassword, newPassword } = {}) {
  try {
    if (!userId) {
      throw new AuthError('Authentication required')
    }

    if (!currentPassword) {
      throw new ValidationError('Current password is required', 'currentPassword')
    }

    if (!newPassword || String(newPassword).length < 8) {
      throw new ValidationError('New password must be at least 8 characters', 'newPassword')
    }

    const user = await User.findById(userId).select('+passwordHash')
    if (!user) {
      throw new NotFoundError('User not found')
    }

    const currentMatches = await compare(currentPassword, user.passwordHash)
    if (!currentMatches) {
      logger.audit('password_change_failure', { userId: user._id.toString() })
      throw new ValidationError('Current password is incorrect', 'currentPassword')
    }

    if (await compare(newPassword, user.passwordHash)) {
      throw new ValidationError(
        'New password must be different from the current password',
        'newPassword',
      )
    }

    user.passwordHash = await hash(newPassword)
    await user.save()

    logger.audit('password_change_success', { userId: user._id.toString() })

    return { message: 'Password updated successfully' }
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function getSecurityQuestion(email) {
  try {
    const normalizedEmail = normalizeEmail(email)
    if (!normalizedEmail) {
      return { securityQuestion: GENERIC_SECURITY_QUESTION }
    }

    const user = await User.findOne({ email: normalizedEmail })
    return {
      securityQuestion: user?.securityQuestion || GENERIC_SECURITY_QUESTION,
    }
  } catch (error) {
    throw mapAuthError(error)
  }
}

async function recover({ email, securityAnswer, newPassword }) {
  try {
    const normalizedEmail = normalizeEmail(email)

    if (!newPassword || String(newPassword).length < 8) {
      throw new ValidationError('New password must be at least 8 characters', 'newPassword')
    }

    const user = await User.findOne({ email: normalizedEmail }).select('+securityAnswerHash +passwordHash')

    if (!user || !securityAnswer) {
      logger.audit('password_reset_failure', { email: normalizedEmail })
      throw new ConflictError(GENERIC_RECOVERY_FAILURE, 'RECOVERY_FAILED')
    }

    const answerMatches = await compare(securityAnswer, user.securityAnswerHash)
    if (!answerMatches) {
      logger.audit('password_reset_failure', {
        email: normalizedEmail,
        userId: user._id?.toString?.() || user.id,
      })
      throw new ConflictError(GENERIC_RECOVERY_FAILURE, 'RECOVERY_FAILED')
    }

    user.passwordHash = await hash(newPassword)
    await user.save()

    logger.audit('password_reset_success', {
      email: normalizedEmail,
      userId: user._id?.toString?.() || user.id,
    })

    return { message: GENERIC_RECOVERY_SUCCESS }
  } catch (error) {
    throw mapAuthError(error)
  }
}

module.exports = {
  getSecurityQuestions,
  register,
  login,
  me,
  logout,
  updateProfile,
  changePassword,
  getSecurityQuestion,
  recover,
}
