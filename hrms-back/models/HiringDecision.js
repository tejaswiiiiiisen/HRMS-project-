const mongoose = require('mongoose');

const hiringDecisionSchema = new mongoose.Schema({
    interviewId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Interview',
        required: [true, 'Interview ID is required'],
        unique: true,
        index: true
    },
    applicantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Applicant',
        required: [true, 'Applicant ID is required'],
        index: true
    },
    status: {
        type: String,
        enum: ['Offered', 'Rejected', 'Hold', 'Offer-Accepted', 'Offer-Declined'],
        required: [true, 'Hiring decision status is required']
    },
    offeredSalary: {
        type: Number,
        min: [0, 'Offered salary cannot be negative']
    },
    joiningDate: {
        type: Date
    },
    reviewedByIds: [{
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User'
    }],
    decisionDate: {
        type: Date,
        default: Date.now
    },
    offerLetterUrl: {
        type: String,
        trim: true
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

module.exports = mongoose.model('HiringDecision', hiringDecisionSchema);
