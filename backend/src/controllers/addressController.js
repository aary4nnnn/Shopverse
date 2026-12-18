const asyncHandler = require('../utilities/asyncHandler')
const addressService = require('../services/addressService')

/** Every handler is scoped to `req.user.id`, so one user can never read another's book. */

const listAddresses = asyncHandler(async (req, res) => {
  const result = await addressService.list(req.user.id)
  res.status(200).json(result)
})

const createAddress = asyncHandler(async (req, res) => {
  const address = await addressService.create(req.user.id, req.body)
  res.status(201).json(address)
})

const updateAddress = asyncHandler(async (req, res) => {
  const address = await addressService.update(req.user.id, req.params.id, req.body)
  res.status(200).json(address)
})

const setDefaultAddress = asyncHandler(async (req, res) => {
  const address = await addressService.setDefault(req.user.id, req.params.id)
  res.status(200).json(address)
})

const deleteAddress = asyncHandler(async (req, res) => {
  const result = await addressService.remove(req.user.id, req.params.id)
  res.status(200).json(result)
})

module.exports = {
  listAddresses,
  createAddress,
  updateAddress,
  setDefaultAddress,
  deleteAddress,
}
