const asyncHandler = require('../utilities/asyncHandler')
const cartService = require('../services/cartService')

/** Customer-only cart handlers (User Story 4, contracts/api.md Cart table). */

const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.get(req.user.id)
  res.status(200).json(cart)
})

const addCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addItem(req.user.id, req.body)
  res.status(200).json(cart)
})

const updateCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateItem(req.user.id, req.params.productId, req.body)
  res.status(200).json(cart)
})

const removeCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeItem(req.user.id, req.params.productId)
  res.status(200).json(cart)
})

const clearCart = asyncHandler(async (req, res) => {
  const cart = await cartService.clear(req.user.id)
  res.status(200).json(cart)
})

module.exports = {
  getCart,
  addCartItem,
  updateCartItem,
  removeCartItem,
  clearCart,
}
