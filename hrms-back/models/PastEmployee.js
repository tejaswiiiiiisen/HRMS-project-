const mongoose = require('mongoose');

const pastEmployeeSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    originalId: { type: mongoose.Schema.Types.ObjectId },
    name: { type: String, required: true, trim: true },
    gender: { type: String, required: true },
    email: { 
        type: String, 
        required: true, 
        trim: true
    },
    employeeId: { type: String },
    role: { 
        type: String, 
        default: 'employee' 
    },
    isActive: { type: Boolean, default: false },
    profile: { type: mongoose.Schema.Types.Mixed },
    deletedAt: { type: Date, default: Date.now }
}, { 
    timestamps: true,
    collection: 'past_employees'
});

// Index to optimize listing/search for past employees
pastEmployeeSchema.index({ name: 'text', email: 'text', employeeId: 'text' });

module.exports = mongoose.model('PastEmployee', pastEmployeeSchema);
