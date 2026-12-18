const asyncHandler = require('../utilities/asyncHandler')
const authService = require('../services/authService')

const listSecurityQuestions = asyncHandler(async (req, res) => {
  const questions = await authService.getSecurityQuestions()
  res.status(200).json({ questions })
})

const register = asyncHandler(async (req, res) => {
  const user = await authService.register(req.body)
  res.status(201).json(user)
})

const login = asyncHandler(async (req, res) => {
  const data = await authService.login(req.body)
  res.status(200).json(data)
})

const logout = asyncHandler(async (req, res) => {
  const data = await authService.logout(req.user)
  res.status(200).json(data)
})

const me = asyncHandler(async (req, res) => {
  const user = await authService.me(req.user?.id)
  res.status(200).json(user)
})

const updateMe = asyncHandler(async (req, res) => {
  const user = await authService.updateProfile(req.user?.id, req.body)
  res.status(200).json(user)
})

const changePassword = asyncHandler(async (req, res) => {
  const data = await authService.changePassword(req.user?.id, req.body)
  res.status(200).json(data)
})

const securityQuestion = asyncHandler(async (req, res) => {
  const data = await authService.getSecurityQuestion(req.query.email)
  res.status(200).json(data)
})

const recover = asyncHandler(async (req, res) => {
  const data = await authService.recover(req.body)
  res.status(200).json(data)
})

module.exports = {
  listSecurityQuestions,
  register,
  login,
  logout,
  me,
  updateMe,
  changePassword,
  securityQuestion,
  recover,
}
