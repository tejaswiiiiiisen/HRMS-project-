const mongoose = require('mongoose');

const companySettingsSchema = new mongoose.Schema({
    // --- Global Configuration ---
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    companyName: { type: String, required: true, default: 'HRMS Portal' },
    companyLogoUrl: { type: String, default: '' },
    timezone: { type: String, required: true, default: 'UTC' }, // e.g., 'Asia/Kolkata' or 'America/New_York'
    currency: { type: String, required: true, default: 'USD' }, // ISO 4217 code
    brandColor: { type: String, default: '#3B82F6' },
    dateFormat: { type: String, enum: ['MM/DD/YYYY', 'DD/MM/YYYY'], default: 'MM/DD/YYYY' },
    lastCompanyUpdate: { type: Date, default: null },
    roles: { 
        type: [String], 
        default: ['employee', 'manager', 'hr', 'admin'] 
    },
    departments: { 
        type: [String], 
        default: ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'] 
    },
    address: { type: String, default: '' },
    country: { type: String, default: '' },
    state: { type: String, default: '' },
    district: { type: String, default: '' },
    city: { type: String, default: '' },
    zipCode: { type: String, default: '' },
    
    // --- Attendance & Time Tracking ---
    attendance: {
        workDayStart: { type: String, required: true, default: '09:00' }, // HH:mm format
        workDayEnd: { type: String, required: true, default: '17:00' },
        // Ties into the tardiness requirement from our PRD
        lateGracePeriodMinutes: { type: Number, required: true, default: 15 }, 
        workingDays: { 
            type: [String], 
            enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
            default: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday']
        }
    },

    // --- Leave Management ---
    leave: {
        financialYearStartMonth: { type: Number, required: true, default: 4 }, // 1 = Jan, 4 = April
        defaultAnnualLeaveQuota: { type: Number, required: true, default: 21 },
        allowLeaveCarryForward: { type: Boolean, default: false },
        maxCarryForwardDays: { type: Number, default: 0 }
    },

    // --- Payroll Operations ---
    payroll: {
        payCycleDuration: { type: String, enum: ['Monthly', 'Bi-Weekly', 'Weekly'], default: 'Monthly' },
        defaultPayDate: { type: Number, required: true, default: 1 }, // 1st of the month
        taxIdentifierName: { type: String, default: 'TIN' }, // E.g., 'PAN', 'SSN', 'VAT'
        customAllowances: [{
            name: { type: String, required: true },
            isTaxable: { type: Boolean, default: true },
            defaultAmount: { type: Number, default: 0 }
        }],
        customDeductions: [{
            name: { type: String, required: true },
            defaultAmount: { type: Number, default: 0 }
        }]
    },

    // --- Security & System ---
    security: {
        sessionTimeoutMinutes: { type: Number, default: 120 },
        // For enterprise clients who want to restrict HRMS access to office WiFi
        allowedIpRanges: [{ type: String }], 
        enforceTwoFactorAuth: { type: Boolean, default: false }
    },

    // Audit Trail: Critical for Super Admin actions
    lastUpdatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }

}, { timestamps: true });

// --- Middleware: Enforce Singleton Pattern per Organization ---
companySettingsSchema.pre('save', async function () {
    // If this is a new document being created
    if (this.isNew) {
        // Check if a settings document already exists for this organization
        const query = this.organizationId ? { organizationId: this.organizationId } : { organizationId: null };
        const count = await mongoose.models.CompanySettings.countDocuments(query);
        if (count > 0) {
            throw new Error('A CompanySettings document already exists for this organization. You must update the existing document rather than creating a new one.');
        }
    }
});

module.exports = mongoose.model('CompanySettings', companySettingsSchema);