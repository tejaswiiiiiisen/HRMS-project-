const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { NoteSchema, DocumentSchema, BankDetailsSchema } = require('./subschemas/ProfileDetails');

const userSchema = new mongoose.Schema({
    // --- Core Identity ---
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    name: { type: String, required: true, trim: true },
    gender: {type: String, required: true},
    email: { 
        type: String, 
        required: true, 
        unique: true, 
        lowercase: true,
        trim: true,
        match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
    },
    password: { type: String, required: true, select: false }, 
    passwordChangedAt: { type: Date }, // Added timestamp for security tracking
    
    employeeId: { type: String, unique: true, sparse: true },
    role: { 
        type: String, 
        default: 'employee' 
    },
    isActive: { type: Boolean, default: true },
    mustChangePassword: { type: Boolean, default: false },
    hasLoggedIn: { type: Boolean, default: false },
    
    // --- Profile Segregation ---
    profile: {
        avatar: { type: String, default: null },
        personal: {
            phone: String,              // E.164 format: "+919876543210"
            phoneCountryCode: String,   // ISO code: "IN", "US"
            alternatePhone: String,     // E.164 format (optional)
            dob: Date,
            fathersName: String,
            address: {
                addressLine1: { type: String, default: '' },
                addressLine2: { type: String, default: '' },
                country: { type: String, default: '' },
                countryCode: { type: String, default: '' },
                state: { type: String, default: '' },
                stateCode: { type: String, default: '' },
                city: { type: String, default: '' },
                district: { type: String, default: '' },
                postalCode: { type: String, default: '' },
                landmark: { type: String, default: '' },
            },
        },
        employment: {
            department: String,
            designation: String, // Added: "What work he is doing"
            reportingManager: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
            workLocation: String,
            employmentType: {
                type: String,
                enum: ['Full-Time', 'Part-Time', 'Contract', 'Internship'],
                default: 'Full-Time'
            },
            joiningDate: Date,
            skills: { type: [String], default: [] },
            shiftId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shift', default: null },
            shiftName: { type: String, default: '' },
            shiftTiming: { type: String, default: '' },
            batchNo: { type: String, default: '' },
            companyName: { type: String, default: '' }
        },
        financial: {
            bankDetails: { type: BankDetailsSchema, default: () => ({}) },
            panNumber: String,
            esicNumber: String,
            pfNumber: String,
            monthlyCTC: { type: Number, default: 0 },
            basicSalary: { type: Number, default: 0 },
            paidLeaveBalance: { type: Number, default: null },
            lwpBalance: { type: Number, default: 0 },
            activeAllowances: [{
                name: { type: String, required: true },
                amount: { type: Number, required: true }
            }],
            activeDeductions: [{
                name: { type: String, required: true },
                amount: { type: Number, required: true }
            }],
        },
        records: {
            documents: [DocumentSchema],
            certificates: [DocumentSchema],
            notes: [NoteSchema]
        },
        additionalInfo: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },
        settings: {
            theme: { type: String, enum: ['light', 'dark'], default: 'light' },
            preferences: {
                email_leave_requests: { type: Boolean, default: true },
                email_payroll_processing: { type: Boolean, default: true },
                email_onboarding: { type: Boolean, default: true },
                system_attendance_summary: { type: Boolean, default: true },
                system_project_deadlines: { type: Boolean, default: true },
                slackTeamsWebhook: { type: String, default: '' },
                slackTeamsEnabled: { type: Boolean, default: false }
            }
        }
    }
}, { 
    timestamps: true,
    toJSON: { virtuals: true }, 
    toObject: { virtuals: true } 
});

// --- Middleware & Methods ---

userSchema.pre('save', async function () {
    // Sanitize address if it is a string primitive (e.g. legacy data seeded as "")
    if (this.profile && this.profile.personal && typeof this.profile.personal.address === 'string') {
        this.profile.personal.address = undefined;
    }
    // Initialize paidLeaveBalance for new users based on CompanySettings
    if (this.isNew) {
        try {
            const CompanySettings = mongoose.model('CompanySettings');
            const settings = await CompanySettings.findOne(this.organizationId ? { organizationId: this.organizationId } : { organizationId: null });
            const defaultQuota = settings?.leave?.defaultAnnualLeaveQuota;

            if (defaultQuota !== undefined && defaultQuota !== null) {
                if (this.profile?.financial?.paidLeaveBalance === null || this.profile?.financial?.paidLeaveBalance === undefined || this.profile?.financial?.paidLeaveBalance === 21) {
                    if (!this.profile) this.profile = {};
                    if (!this.profile.financial) this.profile.financial = {};
                    this.profile.financial.paidLeaveBalance = defaultQuota;
                }
            } else {
                if (!this.profile) this.profile = {};
                if (!this.profile.financial) this.profile.financial = {};
                this.profile.financial.paidLeaveBalance = null;
            }
        } catch (err) {
            console.error('Error setting default paidLeaveBalance from settings:', err);
        }
    }

    // Only hash the password if it has been modified (or is new)
    if (!this.isModified('password')) return;

    const salt = await bcrypt.genSalt(10);
    this.password = await bcrypt.hash(this.password, salt);
    
    // Architect Note: If the document isn't new, update the passwordChangedAt timestamp.
    // We subtract 1000ms (1 second) to account for database saving delays, 
    // ensuring the token is always issued AFTER this timestamp.
    if (!this.isNew) {
        this.passwordChangedAt = Date.now() - 1000; 
    }
});

// Instance method to check password
userSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

// Instance method to check if password was changed AFTER a token was issued
userSchema.methods.changedPasswordAfter = function (JWTTimestamp) {
    if (this.passwordChangedAt) {
        const changedTimestamp = parseInt(this.passwordChangedAt.getTime() / 1000, 10);
        return JWTTimestamp < changedTimestamp;
    }
    // False means NOT changed
    return false;
};

// Clean JSON output: Ensure sensitive data NEVER leaves the server
userSchema.methods.toJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    delete obj.passwordChangedAt; // Security: Don't leak this data to the frontend
    return obj;
};

// Indexes for optimized database queries
userSchema.index({ name: 'text' });
userSchema.index({ 'profile.employment.department': 1, isActive: 1 });

module.exports = mongoose.model('User', userSchema);