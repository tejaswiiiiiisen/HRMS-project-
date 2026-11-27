const mongoose = require('mongoose');

const payrollBatchSchema = new mongoose.Schema({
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
    batchName: {
        type: String,
        default: function() {
            const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
            return `${months[this.month - 1]} ${this.year} Payroll`;
        }
    },
    processedAt: {
        type: Date,
        default: Date.now
    },
    status: {
        type: String,
        enum: ['Processing', 'Completed', 'Failed'],
        default: 'Processing'
    },
    processedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    excelFileUrl: {
        type: String,
        default: null
    },
    totalEmployees: {
        type: Number,
        default: 0
    },
    errorMessage: {
        type: String,
        default: null
    },
    fileSource: {
        type: String,
        enum: ['cloudinary', 'local'],
        default: 'local'
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    isFinalized: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

payrollBatchSchema.index({ month: 1, year: 1, organizationId: 1 }, { unique: true });
payrollBatchSchema.index({ processedAt: -1, createdAt: -1 });

module.exports = mongoose.model('PayrollBatch', payrollBatchSchema);
