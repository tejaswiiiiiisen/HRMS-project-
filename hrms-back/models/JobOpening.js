const mongoose = require('mongoose');

const screeningQuestionSchema = new mongoose.Schema({
    questionText: { type: String, required: true },
    isOptional: { type: Boolean, default: false }
});

const jobOpeningSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        required: true,
        index: true
    },
    title: { type: String, required: true, trim: true },
    department: { type: String, required: true, trim: true },
    employmentType: { type: String, required: true },
    openings: { type: Number, required: true, min: 1 },
    experienceRequired: { type: String, required: true },
    location: { type: String, required: true },
    description: { type: String, required: true },
    status: { 
        type: String, 
        enum: ['Draft', 'Active', 'Closed'], 
        default: 'Draft' 
    },
    slug: { type: String, required: true },
    workMode: { 
        type: String, 
        enum: ['On-site', 'Hybrid', 'Remote'], 
        required: true 
    },
    salaryRange: { type: String, required: true },
    deadline: { type: String, required: true }, // Keeping it String to match the date picker value format easily
    screeningQuestions: [screeningQuestionSchema]
}, { 
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// A compound index to ensure slugs are unique per organization
jobOpeningSchema.index({ organizationId: 1, slug: 1 }, { unique: true });

// Define virtual for dynamic count of applicants
jobOpeningSchema.virtual('applicantsCount', {
    ref: 'Applicant',
    localField: '_id',
    foreignField: 'jobId',
    count: true
});

module.exports = mongoose.model('JobOpening', jobOpeningSchema);
