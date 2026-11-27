const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const customerSchema = new mongoose.Schema({
    name: { 
        type: String, 
        required: [true, 'Name is required'], 
        trim: true 
    },
    email: { 
        type: String, 
        required: [true, 'Email is required'], 
        unique: true, 
        lowercase: true,
        trim: true,
        match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address']
    },
    password: { 
        type: String, 
        required: [true, 'Password is required'],
        select: false 
    },
    companyName: { 
        type: String, 
        required: [true, 'Company name is required'], 
        trim: true 
    },
    subscriptionPlan: { 
        type: String, 
        required: [true, 'Subscription plan is required'], 
        enum: ['Growth', 'Professional', 'Enterprise'],
        default: 'Growth'
    },
    subscriptionStatus: { 
        type: String, 
        enum: ['Active', 'Past_Due', 'Canceled'], 
        default: 'Active' 
    },
    razorpayCustomerId: { 
        type: String,
        default: null
    },
    phone: {
        type: String,
        default: null
    },
    phoneCountryCode: {
        type: String,
        default: null
    },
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
    purchaseDate: {
        type: Date,
        default: null
    },
    startDate: {
        type: Date,
        default: null
    },
    expiryDate: {
        type: Date,
        default: null
    },
    amountPaid: {
        type: Number,
        default: 0
    },
    billingCycle: {
        type: String,
        enum: ['Monthly', 'Yearly'],
        default: 'Monthly'
    },
    paymentStatus: {
        type: String,
        enum: ['Paid', 'Unpaid', 'Pending', 'Failed'],
        default: 'Paid'
    },
    transactionId: {
        type: String,
        default: null
    },
    lastLogin: {
        type: Date,
        default: null
    },
    addonSlots: {
        type: Number,
        default: 0
    },
    addons: [{
        name: { type: String, required: true },
        slots: { type: Number, required: true },
        price: { type: Number, required: true },
        purchaseDate: { type: Date, default: Date.now },
        transactionId: { type: String, required: true }
    }],
    hrmsTenantId: { 
        type: mongoose.Schema.Types.ObjectId, 
        ref: 'CompanySettings' 
    }
}, { 
    timestamps: true 
});

customerSchema.pre('save', async function () {
    if (!this.isModified('password')) return;
    try {
        const salt = await bcrypt.genSalt(10);
        this.password = await bcrypt.hash(this.password, salt);
    } catch (err) {
        throw err;
    }
});

customerSchema.methods.comparePassword = async function (candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

customerSchema.methods.toJSON = function () {
    const obj = this.toObject();
    delete obj.password;
    return obj;
};

module.exports = mongoose.model('Customer', customerSchema);
