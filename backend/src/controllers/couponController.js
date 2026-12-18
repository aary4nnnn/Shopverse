const asyncHandler = require('../utilities/asyncHandler')
const couponService = require('../services/couponService')

const createCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.create(req.user.id, req.body)
  res.status(201).json(coupon)
})

const listMyCoupons = asyncHandler(async (req, res) => {
  const result = await couponService.listMine(req.user.id, req.query)
  res.status(200).json(result)
})

const getMyCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.getMine(req.params.id, req.user.id)
  res.status(200).json(coupon)
})

const updateCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.update(req.params.id, req.user.id, req.body)
  res.status(200).json(coupon)
})

const deleteCoupon = asyncHandler(async (req, res) => {
  const coupon = await couponService.softDelete(req.params.id, req.user.id)
  res.status(200).json(coupon)
})

/**
 * Rejection is a business outcome rather than an HTTP error (FR-057), so
 * this always answers `200` whether or not the coupon validated.
 */
const validateCoupon = asyncHandler(async (req, res) => {
  const result = await couponService.validateForCustomer(req.user.id, req.body.code)
  res.status(200).json(result)
})

/**
 * Checkout's browsable coupon list. Hidden coupons are never included, and
 * every entry has already been validated against the caller's live cart.
 */
const listAvailableCoupons = asyncHandler(async (req, res) => {
  const result = await couponService.listAvailableForCustomer(req.user.id)
  res.status(200).json(result)
})

module.exports = {
  createCoupon,
  listMyCoupons,
  getMyCoupon,
  updateCoupon,
  deleteCoupon,
  validateCoupon,
  listAvailableCoupons,
}
