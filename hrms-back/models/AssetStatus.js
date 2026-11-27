const mongoose = require('mongoose');

const assetStatusSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Status name is required'],
        unique: true,
        trim: true,
        maxlength: [100, 'Status name cannot exceed 100 characters']
    },
    color: {
        type: String,
        default: '#3b82f6',
        trim: true
    },
    sequence: {
        type: Number,
        default: 0
    },
    isDefault: {
        type: Boolean,
        default: false
    },
    isActive: {
        type: Boolean,
        default: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('AssetStatus', assetStatusSchema);
