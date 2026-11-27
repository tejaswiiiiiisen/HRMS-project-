const mongoose = require('mongoose');

const profileUpdateRequestSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    requestedChanges: {
        name: { type: String, trim: true },
        profile: {
            personal: {
                phone: String,
                phoneCountryCode: String,
                alternatePhone: String,
                fathersName: String,
                dob: Date,
                address: {
                    addressLine1: { type: String, default: '' },
                    addressLine2: { type: String, default: '' },
                    country: { type: String, default: '' },
                    countryCode: { type: String, default: '' },
                    state: { type: String, default: '' },
                    stateCode: { type: String, default: '' },
                    city: { type: String, default: '' },
                    district: { type: String, default: '' },
                    postalCode: { type: String, default: '' },
                    landmark: { type: String, default: '' },
                }
            },
            financial: {
                bankDetails: {
                    bankName: { type: String, default: '' },
                    accountName: { type: String, default: '' },
                    accountNumber: { type: String, default: '' },
                    ifscCode: { type: String, default: '' },
                    branch: { type: String, default: '' },
                    accountType: { type: String, default: '' },
                    cancelledCheque: { type: String, default: '' }
                }
            }
        }
    },
    status: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected'],
        default: 'Pending',
        index: true
    },
    rejectionReason: {
        type: String,
        trim: true,
        default: ''
    },
    reviewedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        default: null
    },
    reviewedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true }
});

// One pending update request per employee
profileUpdateRequestSchema.index({ user: 1, status: 1 });

module.exports = mongoose.model('ProfileUpdateRequest', profileUpdateRequestSchema);
