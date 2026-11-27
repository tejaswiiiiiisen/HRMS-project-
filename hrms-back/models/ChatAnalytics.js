const mongoose = require('mongoose');

const chatAnalyticsSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    query: {
        type: String,
        required: true,
        trim: true
    },
    sessionId: {
        type: String,
        required: true,
        index: true
    },
    userRole: {
        type: String,
        trim: true,
        default: "Employee"
    },
    currentPage: {
        type: String,
        trim: true,
        default: "/"
    },
    matchedModules: {
        type: [String],
        default: []
    },
    hasContactRedirect: {
        type: Boolean,
        default: false
    },
    isFallback: {
        type: Boolean,
        default: false
    },
    timestamp: {
        type: Date,
        default: Date.now,
        index: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('ChatAnalytics', chatAnalyticsSchema);
