const asyncHandler = require('../utilities/asyncHandler')
const orderService = require('../services/orderService')

const placeOrder = asyncHandler(async (req, res) => {
  const order = await orderService.placeOrder(req.user.id, req.body)
  res.status(201).json(order)
})

const listMyOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listMine(req.user.id, req.query)
  res.status(200).json(result)
})

const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getById(req.params.id, req.user.id)
  res.status(200).json(order)
})

const cancelOrder = asyncHandler(async (req, res) => {
  const order = await orderService.cancel(req.params.id, req.user.id)
  res.status(200).json(order)
})

const listMerchantOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listForMerchant(req.user.id, req.query)
  res.status(200).json(result)
})

const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await orderService.updateStatus(req.params.id, req.user.id, req.body?.status)
  res.status(200).json(order)
})

module.exports = {
  placeOrder,
  listMyOrders,
  getOrder,
  cancelOrder,
  listMerchantOrders,
  updateOrderStatus,
}
