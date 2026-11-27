const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const otpService = require('../services/otpService');

/**
 * POST /auth/send-otp
 * Send a 6-digit OTP to the provided email address.
 */
exports.sendOtp = asyncHandler(async (req, res, next) => {
    const { email } = req.body;

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        throw new AppError('A valid email address is required.', 400);
    }

    const result = await otpService.sendOtp(email);

    const response = {
        success: true,
        message: 'OTP sent successfully.',
    };

    res.status(200).json(response);
});

/**
 * POST /auth/verify-otp
 * Verify a 6-digit OTP for the provided email address.
 */
exports.verifyOtp = asyncHandler(async (req, res, next) => {
    const { email, otp } = req.body;

    if (!email || !otp) {
        throw new AppError('Email and OTP are required.', 400);
    }

    if (!/^\d{6}$/.test(otp)) {
        throw new AppError('OTP must be a 6-digit number.', 400);
    }

    try {
        const result = await otpService.verifyOtp(email, otp);
        res.status(200).json({
            success: true,
            message: result.message,
        });
    } catch (err) {
        throw new AppError(err.message, 400);
    }
});

/**
 * POST /auth/resend-otp
 * Resend a new OTP (invalidates previous one).
 */
exports.resendOtp = asyncHandler(async (req, res, next) => {
    const { email } = req.body;

    if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
        throw new AppError('A valid email address is required.', 400);
    }

    const result = await otpService.resendOtp(email);

    const response = {
        success: true,
        message: 'OTP resent successfully.',
    };

    res.status(200).json(response);
});
