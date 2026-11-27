const mongoose = require('mongoose');

const interviewViolationSchema = new mongoose.Schema({
    roundId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InterviewRound',
        required: [true, 'Interview Round ID is required'],
        index: true
    },
    timestamp: {
        type: Date,
        default: Date.now
    },
    violationType: {
        type: String,
        enum: ['Tab-Switch', 'Multiple-Faces', 'No-Face', 'Audio-Suspicious', 'Copy-Paste', 'Window-Unfocused'],
        required: [true, 'Violation type is required']
    },
    severity: {
        type: String,
        enum: ['Low', 'Medium', 'High'],
        required: [true, 'Severity is required']
    },
    evidenceUrl: {
        type: String,
        trim: true
    },
    status: {
        type: String,
        enum: ['Logged', 'Reviewed-Valid', 'Reviewed-Ignored'],
        default: 'Logged'
    },
    reviewerNotes: {
        type: String,
        trim: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

module.exports = mongoose.model('InterviewViolation', interviewViolationSchema);
