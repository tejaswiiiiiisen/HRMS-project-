const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    user: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true // Optimizes queries fetching a specific user's history
    },
    // Normalized date string (e.g., "2026-05-06") to strictly enforce the unique daily index
    dateString: {
        type: String,
        required: true,
        match: [/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format. Must be YYYY-MM-DD']
    },
    status: {
        type: String,
        enum: ['Present', 'Absent', 'Half-Day', 'On Leave'],
        required: true,
        default: 'Present'
    },
    workFormat: {
        type: String,
        enum: ['Office', 'Remote', 'Field'],
        required: true,
        default: 'Office'
    },
    
    // --- Timestamps & Analytics ---
    checkInTime: { type: Date },
    checkOutTime: { type: Date },
    
    // Fulfills the PRD requirement for Tardiness Analytics
    isLate: { type: Boolean, default: false },
    lateByMinutes: { type: Number, default: 0 },
    
    // Pre-calculated for fast Payroll generation
    totalWorkedMinutes: { type: Number, default: 0 },
    
    // --- Security & Audit ---
    // Critical for verifying 'Remote' or 'Field' check-ins
    checkInIpAddress: { type: String }, 
    
    notes: {
        type: String,
        trim: true,
        maxlength: 500 // Prevent database bloat from massive text payloads
    }
}, {
    timestamps: true 
});

// --- Indexes ---
// strictly enforce one record per user, per calendar day
attendanceSchema.index({ user: 1, dateString: 1 }, { unique: true });

// --- Middleware ---
// Automatically calculate total worked minutes before saving if they clocked out
attendanceSchema.pre('save', function () {
    if (this.checkInTime && this.checkOutTime) {
        // Ensure checkOut isn't accidentally set before checkIn
        if (this.checkOutTime < this.checkInTime) {
            throw new Error('Check-out time cannot be before check-in time.');
        }
        
        const diffInMs = this.checkOutTime - this.checkInTime;
        this.totalWorkedMinutes = Math.floor(diffInMs / 60000); // Convert ms to minutes
    }
});

module.exports = mongoose.model('Attendance', attendanceSchema);