const mongoose = require('mongoose');

const interviewEvaluationSchema = new mongoose.Schema({
    roundId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InterviewRound',
        required: [true, 'Interview Round ID is required'],
        index: true
    },
    evaluatorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null // Null represents automated AI evaluations
    },
    isAiEvaluated: {
        type: Boolean,
        default: false
    },
    score: {
        type: Number,
        required: [true, 'Score is required'],
        min: [0, 'Score cannot be negative'],
        max: [100, 'Score cannot exceed 100']
    },
    strengths: [{
        type: String,
        trim: true
    }],
    weaknesses: [{
        type: String,
        trim: true
    }],
    detailedFeedback: {
        type: String,
        required: [true, 'Detailed feedback is required'],
        trim: true
    },
    categoryRatings: {
        type: Map,
        of: {
            type: Number,
            min: [1, 'Category rating must be at least 1'],
            max: [5, 'Category rating cannot exceed 5']
        }
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

module.exports = mongoose.model('InterviewEvaluation', interviewEvaluationSchema);
