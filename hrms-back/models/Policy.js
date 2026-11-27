const mongoose = require('mongoose');

const policySchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    category: {
        type: String,
        required: [true, 'Policy category is required'],
        unique: true,
        enum: ['hr', 'admin', 'it', 'company'],
        index: true
    },
    title: {
        type: String,
        required: [true, 'Policy title is required'],
        trim: true
    },
    fileName: {
        type: String,
        required: [true, 'File name is required']
    },
    filePath: {
        type: String,
        required: [true, 'File path is required']
    },
    fileSize: {
        type: Number,
        required: [true, 'File size is required']
    },
    uploadedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model('Policy', policySchema);
