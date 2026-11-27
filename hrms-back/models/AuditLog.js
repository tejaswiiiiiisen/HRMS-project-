const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    action: { 
        type: String, 
        required: true 
    }, // e.g. 'ADMIN_PASSWORD_OVERRIDE'
    performedBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: false 
    },
    targetUser: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User' 
    },
    details: { 
        type: String, 
        required: true 
    },
    ipAddress: { 
        type: String 
    },
    userAgent: { 
        type: String 
    }
}, { 
    timestamps: true 
});

module.exports = mongoose.model('AuditLog', auditLogSchema);
