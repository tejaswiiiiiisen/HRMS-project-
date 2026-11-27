const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema({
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
    description: { 
        type: String, 
        trim: true 
    }
}, { timestamps: true });

departmentSchema.index({ name: 1, organizationId: 1 }, { unique: true });

module.exports = mongoose.model('Department', departmentSchema);
