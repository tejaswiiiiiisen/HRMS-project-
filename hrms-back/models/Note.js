const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema({
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: [true, 'Note must belong to a user'],
        index: true,
    },
    title: {
        type: String,
        required: [true, 'Title is required'],
        trim: true,
        maxlength: [80, 'Title cannot exceed 80 characters'],
    },
    description: {
        type: String,
        default: '',
        trim: true,
        maxlength: [500, 'Description cannot exceed 500 characters'],
    },
    priority: {
        type: String,
        enum: ['high', 'medium', 'low', null],
        default: null,
    },
    pinned: {
        type: Boolean,
        default: false,
    },
    x: {
        type: Number,
        default: 0,
    },
    y: {
        type: Number,
        default: 0,
    },
}, {
    timestamps: true,
});

// Compound index for fast user-scoped queries with pinned notes first
noteSchema.index({ user: 1, pinned: -1, createdAt: -1 });

module.exports = mongoose.model('Note', noteSchema);
