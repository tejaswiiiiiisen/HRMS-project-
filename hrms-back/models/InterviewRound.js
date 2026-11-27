const mongoose = require('mongoose');
const crypto = require('crypto');

const interviewRoundSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: [true, 'Interview ID is required'],
        index: true
    },
    roundNumber: {
        type: Number,
        required: [true, 'Round number is required'],
        min: [1, 'Round number must be at least 1']
    },
    roundType: {
        type: String,
        required: [true, 'Round type is required']
    },
    interviewerName: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['Scheduled', 'In-Progress', 'Completed', 'Evaluation-Completed', 'Failed'],
        default: 'Scheduled'
    },
    interviewerIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    scheduledTime: {
        type: Date,
        required: [true, 'Scheduled time is required']
    },
    durationMinutes: {
        type: Number,
        required: [true, 'Duration in minutes is required'],
        min: [1, 'Duration must be at least 1 minute']
    },
    meetingUrl: {
        type: String,
        trim: true
    },
    aiSessionId: {
        type: String,
        trim: true
    },
    proctoringEnabled: {
        type: Boolean,
        default: false
    },
    notes: {
        type: String,
        trim: true,
        default: ''
    },
    candidateToken: {
        type: String,
        unique: true,
        sparse: true,
        index: true
    },
    candidateTokenExpires: {
        type: Date
    },
    systemCheck: {
        cameraPassed: { type: Boolean, default: false },
        microphonePassed: { type: Boolean, default: false },
        browserCompatible: { type: Boolean, default: false },
        internetConnected: { type: Boolean, default: false },
        checkedAt: { type: Date },
        ipAddress: { type: String },
        userAgent: { type: String }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Ensure a single round number exists uniquely per interview instance
interviewRoundSchema.index({ interviewId: 1, roundNumber: 1 }, { unique: true });

// Auto-generate candidateToken before saving if not already set
interviewRoundSchema.pre('save', function() {
    if (!this.candidateToken) {
        this.candidateToken = crypto.randomUUID();
    }
});

// Virtual to populate evaluations
interviewRoundSchema.virtual('evaluations', {
    ref: 'InterviewEvaluation',
    localField: '_id',
    foreignField: 'roundId'
});

// Virtual to populate violations
interviewRoundSchema.virtual('violations', {
    ref: 'InterviewViolation',
    localField: '_id',
    foreignField: 'roundId'
});

module.exports = mongoose.model('InterviewRound', interviewRoundSchema);
