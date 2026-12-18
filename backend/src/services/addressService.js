const mongoose = require('mongoose')

const User = require('../models/User')
const { AppError, ValidationError, NotFoundError } = require('../utilities/AppError')

const ADDRESS_FIELDS = ['fullName', 'street', 'city', 'state', 'postalCode']
const ADDRESS_TYPES = ['shipping', 'billing']
const MAX_FIELD_LENGTH = 120
const MAX_LABEL_LENGTH = 40
// Keeps the embedded array bounded; the UI is a short picker, not a CRM.
const MAX_ADDRESSES = 10

function mapAddressError(error) {
  if (error instanceof AppError) return error

  if (error?.name === 'ValidationError') {
    const field = Object.keys(error.errors || {})[0]
    return new ValidationError(error.errors?.[field]?.message || 'Invalid address', field)
  }

  return new AppError('Address operation failed')
}

function toAddressResponse(address) {
  return {
    id: address._id.toString(),
    label: address.label || '',
    fullName: address.fullName,
    street: address.street,
    city: address.city,
    state: address.state,
    postalCode: address.postalCode,
    type: address.type,
    isDefault: Boolean(address.isDefault),
    createdAt: address.createdAt,
    updatedAt: address.updatedAt,
  }
}

/**
 * Validates the writable address fields. `partial` skips presence checks so
 * PATCH can send a subset, while still validating whatever is present.
 */
function validateAddressInput(input = {}, { partial = false } = {}) {
  const result = {}

  for (const field of ADDRESS_FIELDS) {
    if (partial && input[field] === undefined) continue

    const value = String(input[field] ?? '').trim()
    if (value.length < 2 || value.length > MAX_FIELD_LENGTH) {
      throw new ValidationError(
        `${field} must be between 2 and ${MAX_FIELD_LENGTH} characters`,
        field,
      )
    }
    result[field] = value
  }

  if (input.label !== undefined) {
    const label = String(input.label ?? '').trim()
    if (label.length > MAX_LABEL_LENGTH) {
      throw new ValidationError(`Label must be ${MAX_LABEL_LENGTH} characters or fewer`, 'label')
    }
    result.label = label
  }

  if (input.type !== undefined) {
    const type = String(input.type ?? '').trim().toLowerCase()
    if (!ADDRESS_TYPES.includes(type)) {
      throw new ValidationError(`Type must be one of: ${ADDRESS_TYPES.join(', ')}`, 'type')
    }
    result.type = type
  }

  if (input.isDefault !== undefined) {
    result.isDefault = Boolean(input.isDefault)
  }

  return result
}

async function loadUser(userId) {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new NotFoundError('User not found')
  }

  const user = await User.findById(userId)
  if (!user) {
    throw new NotFoundError('User not found')
  }

  return user
}

function findAddress(user, addressId) {
  if (!mongoose.Types.ObjectId.isValid(addressId)) {
    throw new NotFoundError('Address not found')
  }

  const address = user.addresses.id(addressId)
  if (!address) {
    throw new NotFoundError('Address not found')
  }

  return address
}

/** Exactly one address of each type may be the default. */
function applyDefault(user, address) {
  user.addresses.forEach((entry) => {
    if (entry.type === address.type && !entry._id.equals(address._id)) {
      entry.isDefault = false
    }
  })
  address.isDefault = true
}

async function list(userId) {
  try {
    const user = await loadUser(userId)
    // Defaults first, then newest, which is also the order the picker uses.
    const sorted = [...user.addresses].sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1
      return new Date(b.createdAt) - new Date(a.createdAt)
    })

    return { data: sorted.map(toAddressResponse) }
  } catch (error) {
    throw mapAddressError(error)
  }
}

async function create(userId, input) {
  try {
    const user = await loadUser(userId)

    if (user.addresses.length >= MAX_ADDRESSES) {
      throw new ValidationError(`You can save at most ${MAX_ADDRESSES} addresses`, 'addresses')
    }

    const fields = validateAddressInput(input)
    const created = user.addresses.create({ ...fields, isDefault: false })
    user.addresses.push(created)

    // The first address of a type is implicitly the default for it.
    const isFirstOfType = !user.addresses.some(
      (entry) => entry.type === created.type && !entry._id.equals(created._id) && entry.isDefault,
    )

    if (fields.isDefault || isFirstOfType) {
      applyDefault(user, created)
    }

    await user.save()
    return toAddressResponse(created)
  } catch (error) {
    throw mapAddressError(error)
  }
}

async function update(userId, addressId, input) {
  try {
    const user = await loadUser(userId)
    const address = findAddress(user, addressId)
    const fields = validateAddressInput(input, { partial: true })

    const { isDefault, ...rest } = fields
    Object.assign(address, rest)

    if (isDefault === true) {
      applyDefault(user, address)
    } else if (isDefault === false && address.isDefault) {
      throw new ValidationError(
        'Set another address as the default instead of unsetting this one',
        'isDefault',
      )
    }

    await user.save()
    return toAddressResponse(address)
  } catch (error) {
    throw mapAddressError(error)
  }
}

async function setDefault(userId, addressId) {
  try {
    const user = await loadUser(userId)
    const address = findAddress(user, addressId)

    applyDefault(user, address)
    await user.save()

    return toAddressResponse(address)
  } catch (error) {
    throw mapAddressError(error)
  }
}

async function remove(userId, addressId) {
  try {
    const user = await loadUser(userId)
    const address = findAddress(user, addressId)
    const { type, isDefault } = address

    address.deleteOne()

    // Promote the newest remaining address of that type so a default always exists.
    if (isDefault) {
      const replacement = user.addresses
        .filter((entry) => entry.type === type)
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0]

      if (replacement) applyDefault(user, replacement)
    }

    await user.save()
    return { id: addressId, deleted: true }
  } catch (error) {
    throw mapAddressError(error)
  }
}

module.exports = {
  list,
  create,
  update,
  setDefault,
  remove,
  validateAddressInput,
  toAddressResponse,
  ADDRESS_FIELDS,
  ADDRESS_TYPES,
  MAX_ADDRESSES,
}
