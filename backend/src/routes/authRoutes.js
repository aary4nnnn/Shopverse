const express = require('express')

const authController = require('../controllers/authController')
const authenticate = require('../middleware/authenticate')
const {
  loginLimiter,
  registerLimiter,
  recoveryLimiter,
} = require('../middleware/rateLimiter')

const router = express.Router()

router.get('/security-questions', authController.listSecurityQuestions)
router.post('/register', registerLimiter, authController.register)
router.post('/login', loginLimiter, authController.login)
router.post('/logout', authenticate, authController.logout)
router.get('/me', authenticate, authController.me)
router.patch('/me', authenticate, authController.updateMe)
router.post('/change-password', authenticate, loginLimiter, authController.changePassword)
router.get('/security-question', recoveryLimiter, authController.securityQuestion)
router.post('/recover', recoveryLimiter, authController.recover)

module.exports = router
