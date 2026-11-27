const mongoose = require('mongoose');

const holidaySchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Holiday name is required'],
        trim: true,
        maxlength: [200, 'Holiday name cannot exceed 200 characters']
    },
    date: {
        type: Date,
        required: [true, 'Holiday date is required']
    },
    country: {
        type: String,
        required: true,
        default: 'IN',
        uppercase: true,
        trim: true,
        maxlength: 5
    },
    state: {
        type: String,
        trim: true,
        default: null
    },
    type: {
        type: String,
        enum: ['National', 'Regional', 'Optional', 'Company', 'Religious'],
        default: 'National'
    },
    description: {
        type: String,
        trim: true,
        maxlength: [500, 'Description cannot exceed 500 characters'],
        default: ''
    },
    status: {
        type: String,
        enum: ['Active', 'Cancelled', 'Expired'],
        default: 'Active'
    },

    // --- Soft Delete ---
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },

    // --- Audit Trail ---
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
}, {
    timestamps: true
});

// --- Indexes ---
// Prevent duplicate holidays on the same date for the same country
holidaySchema.index({ date: 1, country: 1, isDeleted: 1 });
// Fast lookups for filtering
holidaySchema.index({ isDeleted: 1, status: 1 });
holidaySchema.index({ country: 1, date: 1 });

module.exports = mongoose.model('Holiday', holidaySchema);
