const mongoose = require('mongoose');

const payrollRecordSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    batchId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'PayrollBatch',
        required: true,
        index: true
    },
    employeeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true
    },
    // Employee Particulars
    sNo: { type: Number },
    employeeName: { type: String, required: true },
    department: { type: String, default: '' },
    designation: { type: String, default: '' },
    empIdString: { type: String, default: '' },
    dateOfJoining: { type: Date },

    // Attendance
    totalDaysInMonth: { type: Number, required: true },
    workingDays: { type: Number, required: true },
    daysAttended: { type: Number, required: true },
    leave: { type: Number, default: 0 },
    paidLeave: { type: Number, default: 0 },
    elAdjustment: { type: Number, default: 0 },
    totalDaysConsidered: { type: Number, required: true },
    presentDays: { type: Number, default: 0 },
    absentDays: { type: Number, default: 0 },
    unpaidLeaveDays: { type: Number, default: 0 },
    holidaysCount: { type: Number, default: 0 },
    weekendsCount: { type: Number, default: 0 },
    preJoiningDays: { type: Number, default: 0 },
    lwpDeduction: { type: Number, default: 0 },

    // Dynamic Salary Break-up
    ctc: { type: Number, default: 0 },
    basic: { type: Number, required: true },
    allowancesSnapshot: [{
        name: { type: String },
        amount: { type: Number }
    }],
    grossTotal: { type: Number, required: true },

    // Dynamic Deductions
    fixedDeductions: {
        esic: { type: Number, default: 0 },
        pf: { type: Number, default: 0 },
        companyPfContribution: { type: Number, default: 0 },
        loanInstalment: { type: Number, default: 0 },
        advances: { type: Number, default: 0 },
        unpaidLeaveDeduction: { type: Number, default: 0 }
    },
    customDeductionsSnapshot: [{
        name: { type: String },
        amount: { type: Number }
    }],
    totalDeduction: { type: Number, required: true },

    // Payment Details
    bankName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    paymentDate: { type: Date, default: null },
    netPayable: { type: Number, required: true },
    payslipPdfUrl: { type: String, default: null },
    totalDays: { type: Number, default: 0 },
    payableEarnings: { type: Number, default: 0 },
    payslipSent: { type: Boolean, default: false },
    payslipSentAt: { type: Date, default: null }
}, {
    timestamps: true
});

payrollRecordSchema.index({ batchId: 1, employeeId: 1 }, { unique: true });

module.exports = mongoose.model('PayrollRecord', payrollRecordSchema);
