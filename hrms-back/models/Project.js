const mongoose = require('mongoose');

const projectSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    // --- Core Identity ---
    name: { 
        type: String, 
        required: [true, 'Project name is required'], 
        trim: true,
        maxlength: [100, 'Project name cannot exceed 100 characters']
    },
    // Useful for enterprise systems (e.g., "HRMS-2026")
    projectCode: { 
        type: String, 
        unique: true, 
        sparse: true, 
        uppercase: true, 
        trim: true 
    },
    description: { 
        type: String, 
        default: '',
        trim: true 
    },

    // --- Relational Links ---
    // Links to the User who owns/manages the project
    manager: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User', 
        required: [true, 'A project must have a designated manager'] 
    },
    // Links to the Users assigned to work on it
    teamMembers: [{ 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User' 
    }],

    // --- Timeline & Lifecycle ---
    startDate: { 
        type: Date, 
        default: Date.now 
    },
    targetEndDate: { 
        type: Date, 
        default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    },
    actualEndDate: { 
        type: Date 
    },
    status: { 
        type: String, 
        enum: ['To Do', 'In Progress', 'Completed', 'Blocked', 'On Hold', 'Planning', 'Active'],
        default: 'To Do'
    },

    // --- Audit Trail ---
    createdBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User',
        required: true
    }

}, { 
    timestamps: true,
    toJSON: { virtuals: true }, // Required to pass virtuals to Next.js
    toObject: { virtuals: true }
});

// --- Indexes ---
// Optimizes dashboard loading: "Show me Active projects managed by User X"
projectSchema.index({ status: 1, manager: 1 });
// Optimizes queries for team members checking their assigned projects
projectSchema.index({ teamMembers: 1 });

// --- Virtual Relationships (The Kanban Connection) ---
// This tells Mongoose: "When I ask for tasks, go look in the Task collection 
// where the 'project' field matches this project's _id."
projectSchema.virtual('tasks', {
    ref: 'Task',
    localField: '_id',
    foreignField: 'project'
});

// --- Middleware: Strict State Machine & Timelines ---
projectSchema.pre('validate', function() {
    // 1. Timeline Sanity Check
    if (this.targetEndDate && this.startDate && this.targetEndDate < this.startDate) {
        throw new Error('Target end date cannot be before the start date.');
    }

    // 2. Strict Completion Logic
    if (this.status === 'Completed' && !this.actualEndDate) {
        this.actualEndDate = new Date();
    }

    // 3. Reopening Logic
    if (this.status !== 'Completed' && this.actualEndDate) {
        this.actualEndDate = undefined; // Scrub the end date if moved back to Active
    }
});

module.exports = mongoose.model('Project', projectSchema);