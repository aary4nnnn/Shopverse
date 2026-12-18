const asyncHandler = require('../utilities/asyncHandler')
const productService = require('../services/productService')

/** Public catalogue list — no auth required (User Story 3, FR-023–FR-026). */
const listProducts = asyncHandler(async (req, res) => {
  const result = await productService.list(req.query)
  res.status(200).json(result)
})

/**
 * Public product detail. `optionalAuthenticate` may have populated
 * `req.user`, which lets an owning merchant preview their archived product.
 */
const getProduct = asyncHandler(async (req, res) => {
  const product = await productService.getById(req.params.id, req.user || null)
  res.status(200).json(product)
})

const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.create(req.user.id, req.body)
  res.status(201).json(product)
})

const listMyProducts = asyncHandler(async (req, res) => {
  const result = await productService.listMine(req.user.id, req.query)
  res.status(200).json(result)
})

const getMyProduct = asyncHandler(async (req, res) => {
  const product = await productService.getMine(req.params.id, req.user.id)
  res.status(200).json(product)
})

const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.update(req.params.id, req.user.id, req.body)
  res.status(200).json(product)
})

const deleteProduct = asyncHandler(async (req, res) => {
  const product = await productService.softDelete(req.params.id, req.user.id)
  res.status(200).json(product)
})

const restoreProduct = asyncHandler(async (req, res) => {
  const product = await productService.restore(req.params.id, req.user.id)
  res.status(200).json(product)
})

module.exports = {
  listProducts,
  getProduct,
  createProduct,
  listMyProducts,
  getMyProduct,
  updateProduct,
  deleteProduct,
  restoreProduct,
}
