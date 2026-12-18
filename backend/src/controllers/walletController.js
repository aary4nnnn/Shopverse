const asyncHandler = require('../utilities/asyncHandler')
const walletService = require('../services/walletService')

/** Wallet handlers (User Story 9, contracts/api.md Wallet table). */

const getWallet = asyncHandler(async (req, res) => {
  const wallet = await walletService.getForCustomer(req.user.id)
  res.status(200).json(wallet)
})

module.exports = {
  getWallet,
}
