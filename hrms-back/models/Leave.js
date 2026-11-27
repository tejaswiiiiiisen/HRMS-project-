const mongoose = require('mongoose');

const leaveSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    // Renamed from userId to 'user' to align with standard Mongoose population naming conventions
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    leaveType: {
        type: String,
        // Aligned with standard enterprise leave categories
        enum: ['Sick', 'Casual', 'Earned', 'Maternity', 'Paternity', 'Unpaid', 'Other', 'Vacation'],
        required: true
    },
    
    // --- Duration & Dates ---
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    isHalfDay: { type: Boolean, default: false },
    
    // Minimum 0.5 to support half-days. 
    // NOTE: The backend controller MUST calculate this, do not blindly accept client input.
    numberOfDays: { type: Number, required: true, min: 0.5 }, 
    paidDays: { type: Number, default: 0 },
    unpaidDays: { type: Number, default: 0 },
    
    reason: { 
        type: String, 
        required: true, 
        trim: true,
        maxlength: 500 // Prevent database bloat from massive text payloads
    },
    
    // --- Approval Workflow ---
    status: {
        type: String,
        enum: ['Pending', 'Approved', 'Rejected', 'Cancelled'],
        default: 'Pending'
    },
    reviewedBy: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'User' 
    },
    reviewedAt: { type: Date },
    rejectionReason: { 
        type: String, 
        trim: true,
        maxlength: 500 
    }
}, {
    timestamps: true
});

// --- Indexes for Dashboard Performance ---
// Optimizes HR dashboard queries (e.g., "Show me all Pending leaves starting this month")
leaveSchema.index({ status: 1, startDate: 1 });
// Optimizes an individual employee's leave history view
leaveSchema.index({ user: 1, createdAt: -1 });

// --- Middleware: Strict State Machine ---
leaveSchema.pre('validate', function() {
    // 1. Date Sanity Check
    if (this.startDate > this.endDate) {
        throw new Error('End date cannot be before the start date.');
    }

    // 2. Strict Workflow Rules: Approvals & Rejections
    if (['Approved', 'Rejected'].includes(this.status)) {
        if (!this.reviewedBy) {
            throw new Error(`A leave request cannot be marked as '${this.status}' without a valid reviewer (reviewedBy).`);
        }
        if (!this.reviewedAt) {
            this.reviewedAt = new Date();
        }
    }

    // 3. Strict Workflow Rules: Mandatory Rejection Reason
    if (this.status === 'Rejected' && !this.rejectionReason) {
        throw new Error('A rejection reason must be provided when rejecting a leave request.');
    }

    // 4. State Reset: If a request is somehow reverted to Pending, scrub the review data
    if (this.status === 'Pending') {
        this.reviewedBy = undefined;
        this.reviewedAt = undefined;
        this.rejectionReason = undefined;
    }
});

module.exports = mongoose.model('Leave', leaveSchema);