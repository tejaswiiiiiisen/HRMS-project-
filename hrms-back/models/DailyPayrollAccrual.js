const mongoose = require('mongoose');

const dailyPayrollAccrualSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    employee: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
        index: true
    },
    month: {
        type: Number,
        required: true,
        min: 1,
        max: 12
    },
    year: {
        type: Number,
        required: true
    },
    lastCalculatedDate: {
        type: Date,
        default: Date.now
    },
    daysConsidered: {
        type: Number,
        required: true,
        default: 0
    },
    daysAttended: {
        type: Number,
        required: true,
        default: 0
    },
    lwpDays: {
        type: Number,
        required: true,
        default: 0
    },
    loanDeduction: {
        type: Number,
        required: true,
        default: 0
    },
    accruedGross: {
        type: Number,
        required: true,
        default: 0
    },
    accruedAllowances: {
        type: Number,
        required: true,
        default: 0
    },
    accruedDeductions: {
        type: Number,
        required: true,
        default: 0
    },
    accruedNetPay: {
        type: Number,
        required: true,
        default: 0
    },
    totalCalendarDays: {
        type: Number,
        default: 0
    },
    workingDaysCount: {
        type: Number,
        default: 0
    },
    presentDays: {
        type: Number,
        default: 0
    },
    absentDays: {
        type: Number,
        default: 0
    },
    paidLeaveDays: {
        type: Number,
        default: 0
    },
    unpaidLeaveDays: {
        type: Number,
        default: 0
    },
    holidaysCount: {
        type: Number,
        default: 0
    },
    weekendsCount: {
        type: Number,
        default: 0
    },
    paidDays: {
        type: Number,
        default: 0
    },
    preJoiningDays: {
        type: Number,
        default: 0
    },
    monthlyCTC: {
        type: Number,
        default: 0
    },
    basicSalary: {
        type: Number,
        default: 0
    },
    lwpDeduction: {
        type: Number,
        default: 0
    },
    allowancesSnapshot: [{
        name: String,
        amount: Number
    }],
    customDeductionsSnapshot: [{
        name: String,
        amount: Number
    }],
    totalDays: {
        type: Number,
        default: 0
    },
    payableEarnings: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

// Compound unique index to prevent duplicate accrual records for same employee/month/year
dailyPayrollAccrualSchema.index({ employee: 1, month: 1, year: 1 }, { unique: true });
dailyPayrollAccrualSchema.index({ month: 1, year: 1 });

module.exports = mongoose.model('DailyPayrollAccrual', dailyPayrollAccrualSchema);
