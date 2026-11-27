const mongoose = require('mongoose');

const payrollSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    employee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    month: {
        type: Number,
        required: true,
        min: 1,
        max: 12
    },
    year: {
        type: Number,
        required: true
    },
    baseSalary: {
        type: Number,
        required: true,
        min: 0
    },
    grossPay: {
        type: Number,
        required: true,
        min: 0
    },
    taxDeduction: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    unpaidLeaveDeduction: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    loanDeduction: {
        type: Number,
        required: true,
        min: 0,
        default: 0
    },
    netPay: {
        type: Number,
        required: true,
        min: [0, 'Net pay cannot be negative']
    },
    status: {
        type: String,
        enum: ['Draft', 'Paid', 'Failed'],
        default: 'Draft'
    },
    paymentDate: {
        type: Date,
        default: null
    },
    processedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }
}, {
    timestamps: true
});

// Enforce compound unique index on employee, month, and year
payrollSchema.index({ employee: 1, month: 1, year: 1 }, { unique: true });

module.exports = mongoose.model('Payroll', payrollSchema);