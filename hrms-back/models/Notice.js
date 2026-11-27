const mongoose = require('mongoose');

const noticeSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    // --- Core Content ---
    title: {
        type: String,
        required: [true, 'Notice title is required'],
        trim: true,
        maxlength: [150, 'Title cannot exceed 150 characters']
    },
    content: {
        type: String,
        required: [true, 'Notice content is required']
    },
    category: {
        type: String,
        // Aligned with standard corporate communication channels
        enum: ['General', 'HR', 'Events', 'IT', 'Compliance', 'Management'],
        default: 'General'
    },
    attachmentUrl: { 
        type: String, 
        default: null 
    },

    // --- Targeting & Visibility (Enterprise Feature) ---
    // If arrays are empty, assume global company-wide visibility.
    targetDepartments: [{ type: String }],
    targetRoles: [{ 
        type: String, 
        enum: ['employee', 'manager', 'hr', 'admin'] 
    }],

    // --- State & Lifecycle Management ---
    status: {
        type: String,
        enum: ['Draft', 'Published', 'Archived'],
        default: 'Draft'
    },
    publishDate: { 
        type: Date, 
        default: Date.now 
    },
    expiryDate: { 
        type: Date 
    },

    // --- Engagement & Compliance ---
    isPinned: { 
        type: Boolean, 
        default: false 
    },
    // Useful for policy updates where HR needs to track who read it
    requiresAcknowledgment: { 
        type: Boolean, 
        default: false 
    },

    // --- Audit Trail ---
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User', 
        required: true,
        index: true
    }
}, {
    timestamps: true 
});

// --- Indexes for Feed Performance ---
// Optimizes loading the active feed: "Show published notices, ordered by newest first"
noticeSchema.index({ status: 1, publishDate: -1 });
// Optimizes the query when filtering notices for a specific department
noticeSchema.index({ targetDepartments: 1 });

// --- Middleware: State & Lifecycle Logic ---
noticeSchema.pre('validate', function() {
    // 1. Lifecycle Sanity Check
    if (this.expiryDate && this.publishDate > this.expiryDate) {
        throw new Error('Expiry date cannot be before the publish date.');
    }

    // 2. Auto-Archiving Logic
    // If a notice is being saved/updated and its expiry date has passed, force it to Archived.
    if (this.expiryDate && this.expiryDate < new Date() && this.status === 'Published') {
        this.status = 'Archived';
    }
});

module.exports = mongoose.model('Notice', noticeSchema);