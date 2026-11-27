const express = require('express')
const router = express.Router()
const authController = require('../controllers/auth')
const otpController = require('../controllers/otpController')
const passwordResetController = require('../controllers/passwordResetController')
const { authenticate } = require('../middlewares/auth')

// Public routes
router.post('/register', authController.register)
router.post('/login', authController.login)
router.post('/refresh', authController.refreshToken)
router.post('/logout', authController.logout)

// OTP verification routes (public)
router.post('/send-otp', otpController.sendOtp)
router.post('/verify-otp', otpController.verifyOtp)
router.post('/resend-otp', otpController.resendOtp)

// Email availability check (public) — used during registration
router.post('/check-email', async (req, res) => {
    try {
        const { email } = req.body
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ success: false, message: 'A valid email is required.' })
        }
        const Customer = require('../models/Customer')
        const existing = await Customer.findOne({ email: email.toLowerCase().trim() }).lean()
        return res.status(200).json({ success: true, exists: !!existing })
    } catch (err) {
        return res.status(500).json({ success: false, message: 'Server error.' })
    }
})

// Password reset routes (public)
router.post('/forgot-password', passwordResetController.forgotPassword)
router.post('/verify-reset-otp', passwordResetController.verifyResetOtp)
router.post('/reset-password', passwordResetController.resetPassword)

// Protected routes
router.get('/profile', authenticate, authController.getProfile)
router.patch('/update-password', authenticate, authController.updatePassword)

module.exports = router;

