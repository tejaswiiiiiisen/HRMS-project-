const mongoose = require('mongoose');

const companySchema = new mongoose.Schema({
    companyName: {
        type: String,
        required: [true, 'Company name is required'],
        trim: true
    },
    email: {
        type: String,
        required: [true, 'Admin email is required'],
        lowercase: true,
        trim: true
    },
    adminName: {
        type: String,
        required: [true, 'Admin name is required'],
        trim: true
    },
    plan: {
        type: String,
        required: [true, 'Subscription plan is required']
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Customer',
        required: [true, 'Organization ID is required']
    },
    phone: {
        type: String,
        default: null
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true,
    collection: 'company' // Force collection name to be 'company' as requested
});

module.exports = mongoose.model('Company', companySchema);
