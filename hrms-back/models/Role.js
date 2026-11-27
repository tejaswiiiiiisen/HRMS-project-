const mongoose = require('mongoose');

const roleSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: true, 
        trim: true 
    },
    organizationId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Company', 
        default: null, // null for system default roles (superadmin, admin, hr, employee)
        index: true 
    },
    permissions: [{ 
        type: String // e.g., ['users:create_employee', 'leave:approve_reject']
    }],
    isCustom: { 
        type: Boolean, 
        default: false 
    },
    description: { 
        type: String, 
        trim: true 
    }
}, { timestamps: true });

// A role name must be unique within a tenant context (or globally for system default roles)
roleSchema.index({ name: 1, organizationId: 1 }, { unique: true });

module.exports = mongoose.model('Role', roleSchema);
