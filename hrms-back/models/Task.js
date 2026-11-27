const mongoose = require('mongoose');

const taskSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    project: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Project',
        required: true,
        index: true
    },
    
    // --- Core Content ---
    title: { 
        type: String, 
        required: [true, 'Task title is required'],
        trim: true,
        maxlength: [200, 'Title cannot exceed 200 characters']
    },
    description: { 
        type: String, 
        default: '',
        trim: true 
    },

    // --- Kanban State ---
    status: {
        type: String,
        // Added 'In Review' as it is an industry-standard Kanban column
        enum: ['To Do', 'In Progress', 'In Review', 'Done'],
        default: 'To Do'
    },
    // CRITICAL: Remembers the vertical drag-and-drop order within a specific status column
    position: { 
        type: Number, 
        default: 0 
    },

    // --- Classification & Timelines ---
    priority: { 
        type: String, 
        enum: ['Low', 'Medium', 'High', 'Urgent', 'Critical'], 
        default: 'Medium' 
    },
    tags: [{ 
        type: String, 
        trim: true 
    }], // Array allows for multiple labels (e.g., ['Frontend', 'Bug'])
    dueDate: { 
        type: Date 
    },
    attachments: [{
        url: { type: String, required: true },
        fileType: { type: String, enum: ['image', 'video', 'document', 'audio'], default: 'image' },
        fileName: { type: String, default: '' },
        uploadedAt: { type: Date, default: Date.now }
    }],

    // --- Relational Links & Audit ---
    assignee: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User',
        default: null
    },
    createdBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User',
        required: true
    }
}, { 
    timestamps: true 
});

// --- Indexes for Kanban Performance ---
taskSchema.index({ project: 1, status: 1, position: 1 });
taskSchema.index({ assignee: 1, status: 1 });

// --- Middleware ---
taskSchema.pre('validate', function() {
    if (this.dueDate && this.dueDate < new Date() && this.status !== 'Done') {
    }
});

module.exports = mongoose.model('Task', taskSchema);