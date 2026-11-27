const mongoose = require('mongoose');

const directMessageSchema = new mongoose.Schema({
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    receiver: {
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
    }],
    read: {
        type: Boolean,
        default: false
    }
}, { timestamps: true });

directMessageSchema.index({ sender: 1, receiver: 1, createdAt: -1 });
directMessageSchema.index({ receiver: 1, read: 1 });

module.exports = mongoose.model('DirectMessage', directMessageSchema);
