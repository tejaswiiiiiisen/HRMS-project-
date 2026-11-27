const mongoose = require('mongoose');

const designationSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: true, 
        trim: true 
    },
    organizationId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Company', 
        default: null,
        index: true 
    },
    departmentId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'Department', 
        required: true,
        index: true 
    },
    description: { 
        type: String, 
        trim: true 
    }
}, { timestamps: true });

designationSchema.index({ name: 1, organizationId: 1, departmentId: 1 }, { unique: true });

module.exports = mongoose.model('Designation', designationSchema);
