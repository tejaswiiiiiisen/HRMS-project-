const mongoose = require('mongoose');

const assetImportHistorySchema = new mongoose.Schema({
    // --- Tenant Isolation ---
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        required: [true, 'Tenant ID is required'],
        ref: 'CompanySettings'
    },
    
    // --- Import Log Info ---
    fileName: {
        type: String,
        required: [true, 'File name is required'],
        trim: true
    },
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'User ID is required']
    },
    successCount: {
        type: Number,
        default: 0
    },
    failureCount: {
        type: Number,
        default: 0
    },
    date: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

// --- Performance and Filtering Indexes ---
assetImportHistorySchema.index({ tenantId: 1 });
assetImportHistorySchema.index({ tenantId: 1, date: -1 });

module.exports = mongoose.model('AssetImportHistory', assetImportHistorySchema);
