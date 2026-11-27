const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const EmailVerification = require('../models/EmailVerification');
const { sendMail } = require('../utils/mail');
const { getOtpEmailHtml, getOtpEmailSubject } = require('../utils/otpEmailTemplate');

const OTP_EXPIRY_MINUTES = parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10);
const MAX_VERIFY_ATTEMPTS = 5;

/**
 * Generate a cryptographically secure 6-digit OTP.
 */
function generateOtp() {
    // crypto.randomInt is secure and avoids modulo bias
    return crypto.randomInt(100000, 999999).toString();
}

/**
 * Send an OTP to the given email address.
 * Upserts the EmailVerification record (one active OTP per email).
 * In dev mode, logs OTP to console instead of sending email.
 */
async function sendOtp(email) {
    const sanitizedEmail = email.toLowerCase().trim();

    const otp = generateOtp();
    const salt = await bcrypt.genSalt(10);
    const hashedOtp = await bcrypt.hash(otp, salt);

    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    // Upsert: replace any existing OTP for this email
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

    // Send email via Nodemailer
    try {
        await sendMail({
            to: sanitizedEmail,
            subject: getOtpEmailSubject(),
            html: getOtpEmailHtml(otp, OTP_EXPIRY_MINUTES),
        });
    } catch (emailErr) {
        console.error('❌ Failed to send OTP email:', emailErr.message);
        // Fallback in development/test or when SMTP is not configured
        const isDevOrTest = process.env.NODE_ENV === 'development' || process.env.NODE_ENV === 'test' || !process.env.SMTP_HOST || process.env.SMTP_HOST === 'smtp.mailtrap.io';
        if (isDevOrTest) {
            console.log('\n----------------------------------------------------');
            console.log(`🔑 [DEV/FALLBACK] OTP for ${sanitizedEmail}: ${otp}`);
            console.log('----------------------------------------------------\n');
        } else {
            throw new Error('Failed to send verification email. Please try again later.');
        }
    }

    console.log(`🔑 [DEV-OTP] Generated OTP for ${sanitizedEmail}: ${otp}`);
    return { success: true, devOtp: otp };
}

/**
 * Verify an OTP for the given email.
 * Returns { success: true } or throws a descriptive error.
 */
async function verifyOtp(email, otp) {
    const sanitizedEmail = email.toLowerCase().trim();

    const record = await EmailVerification.findOne({ email: sanitizedEmail });

    if (!record) {
        throw new Error('No OTP found for this email. Please request a new one.');
    }

    if (record.verified) {
        return { success: true, message: 'Email is already verified.' };
    }

    if (record.expiresAt < new Date()) {
        throw new Error('OTP has expired. Please request a new one.');
    }

    if (record.attemptsCount >= MAX_VERIFY_ATTEMPTS) {
        throw new Error('Maximum verification attempts exceeded. Please request a new OTP.');
    }

    const isMatch = await bcrypt.compare(otp, record.hashedOtp);

    if (!isMatch) {
        // Increment attempt count
        record.attemptsCount += 1;
        await record.save();

        const remaining = MAX_VERIFY_ATTEMPTS - record.attemptsCount;
        throw new Error(
            remaining > 0
                ? `Invalid OTP. ${remaining} attempt(s) remaining.`
                : 'Maximum verification attempts exceeded. Please request a new OTP.'
        );
    }

    // Success — mark as verified
    record.verified = true;
    await record.save();

    return { success: true, message: 'Email verified successfully.' };
}

/**
 * Resend OTP — generates a new OTP and replaces the old one.
 */
async function resendOtp(email) {
    return sendOtp(email); // sendOtp already upserts
}

/**
 * Check if an email has been verified (has a verified=true record).
 */
async function isEmailVerified(email) {
    const sanitizedEmail = email.toLowerCase().trim();
    const record = await EmailVerification.findOne({
        email: sanitizedEmail,
        verified: true,
        expiresAt: { $gt: new Date() }, // Only count non-expired verified records
    });
    return !!record;
}

module.exports = {
    generateOtp,
    sendOtp,
    verifyOtp,
    resendOtp,
    isEmailVerified,
};
