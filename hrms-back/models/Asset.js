const mongoose = require('mongoose');

const assetSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    // --- Core Identity ---
    assetTag: { 
        type: String, 
        required: true, 
        unique: true, 
        uppercase: true, 
        trim: true 
    }, // e.g., AST-1001
    name: { type: String, required: true, trim: true },
        category: { 
        type: String, 
        required: true 
    },
    
    // --- Hardware & Procurement (Enterprise Needs) ---
    serialNumber: { type: String, unique: true, sparse: true, trim: true },
    manufacturer: { type: String, trim: true },
    model: { type: String, trim: true },
    purchaseDate: { type: Date },
    warrantyExpiry: { type: Date },
    cost: { type: Number, min: 0 },
    
    // --- Assignment & Lifecycle ---
    status: { 
        type: String, 
        default: 'Available' 
    },
    condition: {
        type: String,
        enum: ['New', 'Good', 'Fair', 'Poor', 'Broken'],
        default: 'New'
    },
    
    // --- Assignment Details ---
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    assignedDate: { type: Date, default: null },
    expectedReturnDate: { type: Date, default: null }, // Useful for contractors/interns
    
    // Audit field: Who authorized this assignment? (Critical for RBAC accountability)
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },

    notes: { type: String, default: '', trim: true }
}, { 
    timestamps: true 
});

// --- Indexes for Performance ---
// Optimizes dashboard queries (e.g., "Show me all Available Laptops")
assetSchema.index({ status: 1, category: 1 });
// Optimizes the query to load an employee's specific assets
assetSchema.index({ assignee: 1 });

// --- Middleware & Strict State Validation ---
assetSchema.pre('save', function() {
    // 1. Enforce strict state machine logic[cite: 1]
    if (this.status === 'Assigned' && !this.assignee) {
        throw new Error('An asset cannot be marked as "Assigned" without a valid assignee.');
    }
    
    // 2. Auto-correct status if an assignee is added but the status wasn't explicitly updated
    if (this.assignee && this.status === 'Available') {
        this.status = 'Assigned';
        if (!this.assignedDate) {
            this.assignedDate = new Date();
        }
    }

    // 3. Security/Cleanup: If an asset is returned, retired, or lost, wipe the assignee data
    if (['Available', 'In Maintenance', 'Retired', 'Lost/Stolen'].includes(this.status)) {
        this.assignee = null;
        this.assignedDate = null;
        this.expectedReturnDate = null;
        this.assignedBy = null;
    }
});

module.exports = mongoose.model('Asset', assetSchema);