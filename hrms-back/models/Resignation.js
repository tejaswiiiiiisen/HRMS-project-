const mongoose = require('mongoose');

const resignationSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: true,
        index: true
    },
    reason: {
        type: String,
        required: [true, 'A reason for resignation is required'],
        trim: true,
        maxlength: [2000, 'Reason cannot exceed 2000 characters']
    },
    status: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected'],
        default: 'Pending',
        index: true
    },
    submittedAt: {
        type: Date,
        default: Date.now
    },
    lastWorkingDate: {
        type: Date,
        required: true
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    reviewedAt: {
        type: Date,
        default: null
    },
    adminRemarks: {
        type: String,
        trim: true,
        default: ''
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Compound index: one active resignation per user
resignationSchema.index({ user: 1, status: 1 });

module.exports = mongoose.model('Resignation', resignationSchema);
