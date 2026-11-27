const mongoose = require('mongoose');

const projectMessageSchema = new mongoose.Schema({
    project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
        required: true,
        index: true
    },
    task: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Task',
        index: true,
        default: null
    },
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CompanySettings',
        required: true
    },
    text: {
        type: String,
        default: ''
    },
    media: [{
        url: { type: String, required: true },
        fileType: { type: String, enum: ['image', 'video', 'document', 'audio'], default: 'image' },
        fileName: { type: String, default: '' }
    }]
}, { timestamps: true });

projectMessageSchema.index({ project: 1, createdAt: 1 });
projectMessageSchema.index({ task: 1, createdAt: 1 });

module.exports = mongoose.model('ProjectMessage', projectMessageSchema);
