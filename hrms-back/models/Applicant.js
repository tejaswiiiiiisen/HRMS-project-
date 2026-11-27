const mongoose = require('mongoose');

const screeningAnswerSchema = new mongoose.Schema({
    questionId: { type: String, required: true },
    questionText: { type: String, required: true },
    answer: { type: String, default: "" }
});

const applicantSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
        index: true
    },
    jobId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'JobOpening',
        required: true,
        index: true
    },
    candidateName: { type: String, required: true, trim: true },
    email: { 
        type: String, 
        required: true, 
        trim: true,
        lowercase: true
    },
    phone: { type: String, required: true, trim: true },
    appliedDate: { type: Date, default: Date.now },
    status: { 
        type: String, 
        enum: ['Applied', 'Shortlisted', 'Interview', 'Selected', 'Rejected'], 
        default: 'Applied' 
    },
    resumeName: { type: String, required: true },
    resumeData: { type: String }, // Stores file path on disk (or base64 string for legacy candidates)
    notes: { type: String },
    currentLocation: { type: String, required: true },
    highestQualification: { type: String, required: true },
    yearsOfExperience: { type: Number, required: true, min: 0 },
    availableStartDate: { type: String, required: true },
    portfolioUrl: { type: String },
    gitHubProfile: { type: String },
    linkedInProfile: { type: String },
    currentCompany: { type: String },
    currentCtc: { type: String },
    expectedCtc: { type: String },
    noticePeriod: { type: String },
    coverLetterName: { type: String },
    coverLetterData: { type: String }, // Stores file path on disk (or base64 string for legacy candidates)
    screeningAnswers: [screeningAnswerSchema],
    atsScore: { type: Number, default: null },
    atsSummary: { type: String, default: null }
}, { 
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// Virtual relationship to aggregate all interviews underwent by the applicant
applicantSchema.virtual('interviews', {
    ref: 'Interview',
    localField: '_id',
    foreignField: 'applicantId'
});

module.exports = mongoose.model('Applicant', applicantSchema);
