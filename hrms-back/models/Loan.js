const mongoose = require('mongoose');

const loanSchema = new mongoose.Schema({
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
        index: true 
    },
    loanType: { 
        type: String, 
        // Strict enums prevent garbage data in financial reports
        enum: ['Salary Advance', 'Personal Loan', 'Medical Emergency', 'Equipment Loan'], 
        required: true 
    },
    
    // --- Financial Details ---
    amount: { 
        type: Number, 
        required: true, 
        min: [1, 'Loan amount must be greater than zero'] 
    },
    interestRate: { 
        type: Number, 
        default: 0, 
        min: 0 
    }, // Future-proofing: Supports 0% advances or interest-bearing loans
    tenure: { 
        type: Number, 
        required: true, 
        min: [1, 'Tenure must be at least 1 month'] 
    },
    emiAmount: { type: Number, required: true },
    
    // --- Repayment Tracking ---
    amountPaid: { type: Number, default: 0 },
    
    deductionStartMonth: { 
        type: String, 
        required: true,
        // Enforces strict "YYYY-MM" format so the Payroll cron-job can query reliably
        match: [/^\d{4}-(0[1-9]|1[0-2])$/, 'Deduction start month must be in YYYY-MM format'] 
    },
    
    reason: { 
        type: String, 
        required: true,
        trim: true,
        maxlength: 500 // Prevents DB bloat
    },

    // --- Workflow & Audit ---
    status: { 
        type: String, 
        enum: ['Pending', 'Active', 'Completed', 'Rejected'], 
        default: 'Pending' 
    },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    approvedAt: { type: Date },
    processedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date },
    emiSchedule: [{
        month: Number,
        date: Date,
        principal: Number,
        interest: Number,
        totalEMI: Number,
        remainingBalance: Number,
        status: { type: String, default: 'Pending' }
    }],
    rejectionReason: { type: String, trim: true, maxlength: 500 },
    
    // --- Additional Audit & Recovery Fields ---
    approvedAmount: { type: Number },
    remarks: { type: String, trim: true, maxlength: 500 },
    isPaused: { type: Boolean, default: false }
    
}, { 
    timestamps: true,
    toJSON: { virtuals: true }, // Crucial for passing virtuals to the Next.js frontend
    toObject: { virtuals: true }
});

// --- Indexes ---
// Optimizes the Payroll engine query: "Find all active loans starting this month"
loanSchema.index({ status: 1, deductionStartMonth: 1 });

// --- Virtuals ---
// Dynamically calculates what is left to pay off without storing redundant data
loanSchema.virtual('remainingBalance').get(function() {
    const baseAmount = this.approvedAmount !== undefined && this.approvedAmount !== null ? this.approvedAmount : this.amount;
    return Math.max(0, baseAmount - this.amountPaid);
});

// --- Strict State Validation Middleware ---
loanSchema.pre('validate', function() {
    // 1. Calculate EMI Safely using the standard Amortization formula
    const principalAmount = this.approvedAmount !== undefined && this.approvedAmount !== null ? this.approvedAmount : this.amount;
    const interestRate = this.interestRate || 0;
    const durationInMonths = this.tenure;

    if (principalAmount && durationInMonths) {
        let emi;
        if (interestRate === 0) {
            emi = principalAmount / durationInMonths;
        } else {
            const r = (interestRate / 100) / 12; // Monthly interest rate
            const n = durationInMonths;
            emi = (principalAmount * r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1);
        }
        this.emiAmount = Number(emi.toFixed(2));

        // Generate the emiSchedule array dynamically based on this EMI and save it to the database
        if (['Active', 'Completed'].includes(this.status) && this.deductionStartMonth) {
            const schedule = [];
            let remBalance = principalAmount;
            const r = interestRate === 0 ? 0 : (interestRate / 100) / 12;
            const n = durationInMonths;
            const [startYear, startMonthNum] = this.deductionStartMonth.split('-').map(Number);

            for (let i = 1; i <= n; i++) {
                const currentDate = new Date(startYear, startMonthNum - 1 + (i - 1), 1);
                let interest = 0;
                let principal = 0;
                let totalEMI = this.emiAmount;

                if (interestRate > 0) {
                    interest = Number((remBalance * r).toFixed(2));
                    principal = Number((this.emiAmount - interest).toFixed(2));
                } else {
                    interest = 0;
                    principal = this.emiAmount;
                }

                if (i === n) {
                    // Adjust last month to clear remaining balance exactly
                    principal = Number(remBalance.toFixed(2));
                    totalEMI = Number((principal + interest).toFixed(2));
                    remBalance = 0;
                } else {
                    remBalance = Number((remBalance - principal).toFixed(2));
                }

                schedule.push({
                    month: i,
                    date: currentDate,
                    principal: Number(principal.toFixed(2)),
                    interest: Number(interest.toFixed(2)),
                    totalEMI: Number(totalEMI.toFixed(2)),
                    remainingBalance: Number(remBalance.toFixed(2)),
                    status: this.status === 'Completed' ? 'Paid' : 'Pending'
                });
            }
            this.emiSchedule = schedule;
        }
    }

    // 2. Strict Workflow Rules: Approvals
    if (this.status === 'Active') {
        if (!this.approvedBy) {
            throw new Error('A loan cannot be marked as "Active" without an authorized approver.');
        }
        if (!this.approvedAt) {
            this.approvedAt = new Date();
        }
    }

    // 3. Strict Workflow Rules: Rejections
    if (this.status === 'Rejected' && !this.rejectionReason) {
        // If candidate rejected, sometimes comments are in remarks. Map remarks to rejection reason if empty
        if (this.remarks) {
            this.rejectionReason = this.remarks;
        } else {
            throw new Error('A rejection reason is required when denying a financial request.');
        }
    }

    // 4. Auto-Complete Logic: Protects the Payroll Engine
    // If payroll successfully deducts the final amount, auto-close the loan.
    const finalAmount = this.approvedAmount !== undefined && this.approvedAmount !== null ? this.approvedAmount : this.amount;
    if (this.status === 'Active' && this.amountPaid >= finalAmount) {
        this.status = 'Completed';
    }
});

module.exports = mongoose.model('Loan', loanSchema);