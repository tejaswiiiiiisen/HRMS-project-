const mongoose = require('mongoose');

const emailVerificationSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
    },
    hashedOtp: {
        type: String,
        required: true,
    },
    expiresAt: {
        type: Date,
        required: true,
    },
    attemptsCount: {
        type: Number,
        default: 0,
    },
    verified: {
        type: Boolean,
        default: false,
    },
}, {
    timestamps: true,
});

// TTL index: auto-delete documents 15 minutes after creation
emailVerificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 900 });

// Ensure only one active OTP per email
emailVerificationSchema.index({ email: 1 }, { unique: true });

module.exports = mongoose.model('EmailVerification', emailVerificationSchema);
