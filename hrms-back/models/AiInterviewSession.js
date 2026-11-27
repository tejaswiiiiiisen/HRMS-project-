const mongoose = require('mongoose');

const aiInterviewSessionSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: [true, 'Organization ID is required'],
        index: true
    },
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: [true, 'Interview ID is required'],
        index: true
    },
    interviewRoundId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'InterviewRound',
        required: [true, 'Interview Round ID is required'],
        index: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Applicant',
        required: [true, 'Applicant ID is required']
    },
    status: {
        type: String,
        enum: ['Ready', 'Active', 'Completed', 'Evaluated', 'Failed'],
        default: 'Ready'
    },
    startedAt: {
        type: Date
    },
    completedAt: {
        type: Date
    },
    transcript: {
        type: String,
        default: ''
    },
    summary: {
        type: String,
        default: ''
    },
    metadata: {
        type: mongoose.Schema.Types.Mixed,
        default: {}
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('AiInterviewSession', aiInterviewSessionSchema);
