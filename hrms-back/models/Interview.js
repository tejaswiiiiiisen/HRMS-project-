const mongoose = require('mongoose');

const interviewSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: [true, 'Organization ID is required'],
        index: true
    },
    jobId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'JobOpening',
        required: [true, 'Job Opening ID is required']
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Applicant',
        required: [true, 'Applicant ID is required'],
        index: true
    },
    status: {
        type: String,
        enum: ['Scheduled', 'In-Progress', 'Completed', 'Cancelled', 'Evaluation-Pending'],
        default: 'Scheduled'
    },
    overallScore: {
        type: Number,
        default: 0,
        min: [0, 'Score cannot be negative'],
        max: [100, 'Score cannot exceed 100']
    },
    recommendation: {
        type: String,
        enum: ['Select', 'Reject', 'Hold', 'None'],
        default: 'None'
    },
    notes: {
        type: String,
        trim: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Optimize queries lookup for applicant's interview for a specific job opening
interviewSchema.index({ jobId: 1, applicantId: 1 });

// Virtual to populate rounds belonging to this interview
interviewSchema.virtual('rounds', {
    ref: 'InterviewRound',
    localField: '_id',
    foreignField: 'interviewId'
});

// Virtual to populate final hiring decision
interviewSchema.virtual('hiringDecision', {
    ref: 'HiringDecision',
    localField: '_id',
    foreignField: 'interviewId',
    justOne: true
});

module.exports = mongoose.model('Interview', interviewSchema);
