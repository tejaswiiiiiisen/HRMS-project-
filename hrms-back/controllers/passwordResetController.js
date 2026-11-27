const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { sendOtp, verifyOtp } = require('../services/otpService');
const { sendMail } = require('../utils/mail');
const { getResetEmailHtml, getResetEmailSubject } = require('../utils/resetEmailTemplate');
const { generateOtp } = require('../services/otpService');
const bcrypt = require('bcryptjs');
const EmailVerification = require('../models/EmailVerification');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

const JWT_SECRET = process.env.JWT_SECRET || '';
const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);

/**
 * @desc    Send password-reset OTP to user's email
 * @route   POST /api/auth/forgot-password
 * @access  Public
 */
exports.forgotPassword = asyncHandler(async (req, res, next) => {
    const { email } = req.body;
    if (!email) throw new AppError('Email is required', 400);

    const sanitizedEmail = email.toLowerCase().trim();

    // Check if the user exists (don't reveal if they don't)
    const user = await User.findOne({ email: sanitizedEmail });
    if (!user) {
        // Return success anyway to prevent email enumeration
        return res.status(200).json({
            success: true,
            message: 'If an account with this email exists, a password reset OTP has been sent.',
        });
    }

    if (!user.isActive) {
        throw new AppError('This account has been deactivated. Please contact your administrator.', 403);
    }

    // Generate and store OTP (reuses the EmailVerification model)
    const otp = generateOtp();
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await EmailVerification.findOneAndUpdate(
        { email: sanitizedEmail },
        {
            email: sanitizedEmail,
            hashedOtp,
            expiresAt,
            attemptsCount: 0,
            verified: false,
        },
        { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    // Send the password-reset branded email
    try {
        await sendMail({
            to: sanitizedEmail,
            subject: getResetEmailSubject(),
            html: getResetEmailHtml(otp, OTP_EXPIRY_MINUTES),
        });
    } catch (emailErr) {
        console.error('❌ Failed to send password reset email:', emailErr.message);
        throw new AppError('Failed to send reset email. Please try again later.', 500);
    }

    res.status(200).json({
        success: true,
        message: 'If an account with this email exists, a password reset OTP has been sent.',
    });
});

/**
 * @desc    Verify reset OTP and issue a short-lived reset token
 * @route   POST /api/auth/verify-reset-otp
 * @access  Public
 */
exports.verifyResetOtp = asyncHandler(async (req, res, next) => {
    const { email, otp } = req.body;
    if (!email || !otp) throw new AppError('Email and OTP are required', 400);

    const sanitizedEmail = email.toLowerCase().trim();

    // Verify OTP using the existing service
    try {
        await verifyOtp(sanitizedEmail, otp);
    } catch (err) {
        throw new AppError(err.message, 400);
    }

    // Generate a short-lived reset token (10 min)
    const resetToken = jwt.sign(
        { email: sanitizedEmail, purpose: 'password-reset' },
        JWT_SECRET,
        { expiresIn: '10m' }
    );

    res.status(200).json({
        success: true,
        message: 'OTP verified. You may now reset your password.',
        resetToken,
    });
});

/**
 * @desc    Reset password using a valid reset token
 * @route   POST /api/auth/reset-password
 * @access  Public (but requires valid resetToken)
 */
exports.resetPassword = asyncHandler(async (req, res, next) => {
    const { email, resetToken, newPassword } = req.body;
    if (!email || !resetToken || !newPassword) {
        throw new AppError('Email, reset token, and new password are required', 400);
    }

    const sanitizedEmail = email.toLowerCase().trim();

    // Verify the reset token
    let decoded;
    try {
        decoded = jwt.verify(resetToken, JWT_SECRET);
    } catch (err) {
        throw new AppError('Reset token is invalid or has expired. Please restart the process.', 401);
    }

    if (decoded.email !== sanitizedEmail || decoded.purpose !== 'password-reset') {
        throw new AppError('Invalid reset token.', 401);
    }

    // Validate password strength
    const minLength = 8;
    const hasUppercase = /[A-Z]/.test(newPassword);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(newPassword);
    if (newPassword.length < minLength || !hasUppercase || !hasSpecialChar) {
        throw new AppError(
            'Password must be at least 8 characters, include at least 1 uppercase letter and 1 special character.',
            400
        );
    }

    // Find user and set new password
    const user = await User.findOne({ email: sanitizedEmail }).select('+password');
    if (!user) throw new AppError('User not found.', 404);

    user.password = newPassword;
    await user.save(); // The pre-save hook will hash it

    // Clean up the verification record
    await EmailVerification.deleteMany({ email: sanitizedEmail });

    res.status(200).json({
        success: true,
        message: 'Password has been reset successfully. You can now log in with your new password.',
    });
});
