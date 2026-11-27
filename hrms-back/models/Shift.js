const mongoose = require('mongoose');

const shiftSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    name: { 
        type: String, 
        required: [true, 'Shift name is required'], 
        trim: true 
    },
    startTime: { 
        type: String, 
        required: [true, 'Start time is required'], 
        trim: true 
    },
    endTime: { 
        type: String, 
        required: [true, 'End time is required'], 
        trim: true 
    },
    createdBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: [true, 'Created by is required'] 
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Shift', shiftSchema);
