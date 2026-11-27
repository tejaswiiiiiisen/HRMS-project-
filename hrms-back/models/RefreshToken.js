const mongoose = require('mongoose');

const refreshTokenSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    // Standardized to 'user' for population consistency
    user: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: true,
        index: true
    },
    // We store a cryptographic hash of the token, NEVER the plain text.
    tokenHash: { 
        type: String, 
        required: true, 
        unique: true 
    },
    
    // --- Security & Audit (Session Tracking) ---
    ipAddress: { type: String, trim: true },
    userAgent: { type: String, trim: true }, // e.g., "Mozilla/5.0 (Windows NT 10.0...) Chrome..."
    
    // --- Token Rotation & Revocation State ---
    // Explicitly marks if a token was logged out or forcefully compromised
    isRevoked: { type: Boolean, default: false },
    revokedAt: { type: Date },
    revokedByIp: { type: String },
    
    // Tracks token lineage. If an attacker tries to use a token that already has a 'replacedByTokenHash', 
    // it triggers a Token Reuse Alert, and we instantly nuke the user's entire session chain.
    replacedByTokenHash: { type: String },
    
    // --- Expiry ---
    expiresAt: { type: Date, required: true }
}, { 
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// --- Indexes ---
// 1. TTL Index: Automatically purge documents once the 'expiresAt' date is passed
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// 2. Dashboard Query Optimization: Quickly find all active sessions for a user
refreshTokenSchema.index({ user: 1, isRevoked: 1 });

// --- Virtuals ---
// Helper property to quickly check if a token is valid for use
refreshTokenSchema.virtual('isActive').get(function () {
    return !this.isRevoked && new Date() < this.expiresAt;
});

module.exports = mongoose.model('RefreshToken', refreshTokenSchema);