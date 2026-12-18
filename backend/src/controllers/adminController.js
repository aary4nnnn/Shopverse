const asyncHandler = require('../utilities/asyncHandler')
const adminService = require('../services/adminService')

const listUsers = asyncHandler(async (req, res) => {
  const users = await adminService.listUsers({ role: req.query.role })
  res.status(200).json({ users })
})

const banUser = asyncHandler(async (req, res) => {
  const user = await adminService.banUser(req.user?.id, req.params.userId, req.body)
  res.status(200).json(user)
})

const unbanUser = asyncHandler(async (req, res) => {
  const user = await adminService.unbanUser(req.user?.id, req.params.userId)
  res.status(200).json(user)
})

const removeMerchant = asyncHandler(async (req, res) => {
  const data = await adminService.removeMerchant(req.user?.id, req.params.userId)
  res.status(200).json(data)
})

const listProducts = asyncHandler(async (req, res) => {
  const products = await adminService.listProducts({
    search: req.query.search,
    merchantId: req.query.merchantId,
  })
  res.status(200).json({ products })
})

const getUserDetail = asyncHandler(async (req, res) => {
  const user = await adminService.getUserDetail(req.params.userId)
  res.status(200).json(user)
})

module.exports = {
  listUsers,
  banUser,
  unbanUser,
  removeMerchant,
  listProducts,
  getUserDetail,
}
