const mongoose = require('mongoose');

const assetMappingTemplateSchema = new mongoose.Schema({
    // --- Tenant Isolation ---
    tenantId: {
        type: mongoose.Schema.Types.ObjectId,
        required: [true, 'Tenant ID is required'],
        ref: 'CompanySettings'
    },
    
    // --- Template Details ---
    name: {
        type: String,
        required: [true, 'Template name is required'],
        trim: true,
        maxlength: [100, 'Template name cannot exceed 100 characters']
    },
    description: {
        type: String,
        trim: true,
        default: '',
        maxlength: [500, 'Description cannot exceed 500 characters']
    },
    
    // --- Mappings (HRMS Key -> Excel Header Label) ---
    mappings: {
        type: Map,
        of: String,
        required: [true, 'Mappings are required']
    },
    
    // --- Audit Trail ---
    createdBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Created by user is required']
    }
}, {
    timestamps: true
});

// --- Performance and Integrity Indexes ---
assetMappingTemplateSchema.index({ tenantId: 1 });
assetMappingTemplateSchema.index({ tenantId: 1, name: 1 }, { unique: true });

module.exports = mongoose.model('AssetMappingTemplate', assetMappingTemplateSchema);
