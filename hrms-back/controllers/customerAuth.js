const Customer = require('../models/Customer');
const User = require('../models/User');
const Company = require('../models/Company');
const CompanySettings = require('../models/CompanySettings');
const Invoice = require('../models/Invoice');
const pdfInvoiceService = require('../services/pdfInvoiceService');
const emailService = require('../services/emailService');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { isEmailVerified } = require('../services/otpService');
const plans = require('../config/plans');

const ADDON_TIERS = {
    10: { name: '+10 Employees Pack', price: 99, slots: 10 },
    25: { name: '+25 Employees Pack', price: 199, slots: 25 },
    50: { name: '+50 Employees Pack', price: 349, slots: 50 }
};

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Secure cookie helper for B2B Customers
const getCookieOptions = (maxAgeMs, isStrict = false) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
    path: '/', // Apply cookie globally to permit deletion
    maxAge: maxAgeMs
});

// Secure Scoped Customer Cookie Emitter & Active Generic Cookie Exterminator
const setCustomerAuthCookies = (res, accessToken, refreshToken) => {
    // Actively clear legacy generic cookies to sweep browser state clean
    res.clearCookie('token', { path: '/' });
    res.clearCookie('role', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });

    const maxAgeAccess = 24 * 60 * 60 * 1000;      // 1 Day
    const maxAgeRefresh = 7 * 24 * 60 * 60 * 1000;  // 7 Days

    // Emit strictly scoped customer cookies
    res.cookie('customer_token', accessToken, getCookieOptions(maxAgeAccess));
    if (refreshToken) {
        res.cookie('customer_refreshToken', refreshToken, getCookieOptions(maxAgeRefresh, true));
    }
};

/**
 * Register a new B2B Customer workspace
 */
exports.register = asyncHandler(async (req, res, next) => {
    // Actively purge legacy generic cookies from browser state
    res.clearCookie('token', { path: '/' });
    res.clearCookie('role', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });

    const { name, email, password, companyName, companyEmail, subscriptionPlan, phone, billingCycle } = req.body;

    if (!name || !email || !password || !companyName || !subscriptionPlan) {
        throw new AppError('Name, email, password, company name, and subscription plan are required', 400);
    }

    const sanitizedEmail = email.toLowerCase().trim();
    // Verify admin email is OTP-verified
    const adminVerified = await isEmailVerified(sanitizedEmail);
    if (!adminVerified) {
        throw new AppError('Admin email must be verified before registration.', 400);
    }

    // Verify organization email is OTP-verified (if provided and different from admin email)
    if (companyEmail) {
        const sanitizedCompanyEmail = companyEmail.toLowerCase().trim();
        if (sanitizedCompanyEmail !== sanitizedEmail) {
            const orgVerified = await isEmailVerified(sanitizedCompanyEmail);
            if (!orgVerified) {
                throw new AppError('Organization email must be verified before registration.', 400);
            }
        }
    }
    const existingCustomer = await Customer.findOne({ email: sanitizedEmail });
    if (existingCustomer) {
        throw new AppError('A workspace customer with this email already exists', 400);
    }

    // Check if user already exists in User collection to maintain integrity
    const existingUser = await User.findOne({ email: sanitizedEmail });
    if (existingUser) {
        throw new AppError('A user with this email address already exists', 400);
    }

    // Auto-generate a Razorpay customer ID reference and order payment details
    const razorpayCustomerId = `cust_${Math.random().toString(36).substring(2, 10)}`;
    const transactionId = `pay_${Math.random().toString(36).substring(2, 12)}`;

    const now = new Date();
    const expiryDate = new Date(now);
    const isYearly = billingCycle === 'Yearly';

    if (isYearly) {
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);
    } else {
        expiryDate.setMonth(expiryDate.getMonth() + 1);
    }

    const selectedPlan = plans.find(p => p.id === subscriptionPlan);
    if (!selectedPlan) {
        throw new AppError('Invalid subscription plan selected', 400);
    }
    const amountPaid = isYearly ? selectedPlan.yearlyPriceINR : selectedPlan.priceINR;

    let customer, companySettings, company, adminUser, invoiceRecord;
    let pdfPath = '';

    try {
        // 1. Create Customer first without hrmsTenantId to get an _id
        customer = await Customer.create({
            name,
            email: sanitizedEmail,
            password,
            companyName,
            subscriptionPlan,
            subscriptionStatus: 'Active', // Default active
            razorpayCustomerId,
            phone: phone || null,
            purchaseDate: now,
            startDate: now,
            expiryDate,
            amountPaid,
            billingCycle: billingCycle || 'Monthly',
            paymentStatus: 'Paid',
            transactionId
        });

        // 2. Create company-wide settings eager-seeded with address details from registration
        companySettings = await CompanySettings.create({
            organizationId: customer._id,
            companyName: customer.companyName,
            timezone: 'UTC',
            attendance: { workDayStart: '09:00', workDayEnd: '17:00', lateGracePeriodMinutes: 15 },
            roles: ['employee', 'manager', 'hr', 'admin'],
            departments: ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'],
            address: req.body.address || '',
            country: req.body.country || '',
            state: req.body.state || '',
            district: req.body.district || '',
            city: req.body.city || '',
            zipCode: req.body.zipCode || ''
        });

        // 3. Create Company
        company = await Company.create({
            companyName: customer.companyName,
            email: customer.email,
            adminName: customer.name,
            plan: customer.subscriptionPlan,
            organizationId: customer._id,
            phone: customer.phone
        });

        // 4. Update hrmsTenantId reference in Customer
        customer.hrmsTenantId = companySettings._id;
        await customer.save();

        // 5. Auto-create workspace Super Admin user in the User collection with same credentials and role superadmin
        const adminEmpId = `EMP-${Math.floor(1000 + Math.random() * 9000)}`;
        adminUser = await User.create({
            name,
            email: sanitizedEmail,
            password, // Hashed by User's pre-save middleware
            role: 'superadmin',
            gender: 'Other',
            employeeId: adminEmpId,
            organizationId: customer._id,
            hasLoggedIn: true,
            profile: {
                personal: { phone: phone || '' },
                employment: {
                    department: 'Administration',
                    designation: 'Workspace Owner / Super Admin',
                    companyName: customer.companyName
                }
            }
        });

        // 6. Generate PDF Invoice details
        const today = new Date();
        const invoiceNumber = `INV-${today.getFullYear()}${String(today.getMonth() + 1).padStart(2, '0')}${String(today.getDate()).padStart(2, '0')}-${String(Math.floor(1000 + Math.random() * 9000))}`;
        const dueDate = new Date(expiryDate);

        try {
            pdfPath = await pdfInvoiceService.generateInvoicePDF({
                invoiceNumber,
                issueDate: today,
                dueDate,
                orgName: customer.companyName,
                billingEmail: customer.email,
                planName: subscriptionPlan,
                billingCycle: billingCycle || 'Monthly',
                amount: amountPaid
            });
        } catch (pdfError) {
            console.error('PDF Generation Error:', pdfError);
            pdfPath = '/fallback/path.pdf';
        }

        // 7. Create Database Invoice record
        invoiceRecord = await Invoice.create({
            invoiceNumber,
            customer: customer._id,
            company: company._id,
            amount: amountPaid,
            pdfPath,
            dueDate
        });

        // 8. Trigger Email Notification
        try {
            if (pdfPath !== '/fallback/path.pdf') {
                await emailService.sendInvoiceEmail({
                    toEmail: customer.email,
                    orgName: customer.companyName,
                    planName: subscriptionPlan,
                    amountPaid,
                    transactionId,
                    pdfPath,
                    invoiceNumber
                });
            }
        } catch (emailError) {
            console.error('Email Sending Error:', emailError);
            if (process.env.NODE_ENV === 'development' || !process.env.SMTP_HOST || process.env.SMTP_HOST === 'smtp.mailtrap.io') {
                console.log('⚠️ [DEV MODE] Invoice email failed to send, but bypassing rollback to allow local registration.');
            } else {
                throw new Error('Failed to send invoice email. Registration rolled back.');
            }
        }

        const tokenPayload = {
            id: customer._id.toString(),
            userId: customer._id.toString(),
            scope: 'customer'
        };

        // Sign B2B customer JWT access token and refresh token
        const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '1d' });
        const refreshToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });

        // Set secure scoped customer cookies & actively clear generic ones
        setCustomerAuthCookies(res, accessToken, refreshToken);

        res.status(201).json({
            success: true,
            message: 'Workspace registered successfully',
            accessToken,
            customer: customer.toJSON()
        });

    } catch (err) {
        console.error('❌ Registration Flow Failed, rolling back database changes:', err);

        // Rollback created entries to keep database clean
        if (invoiceRecord) await Invoice.deleteOne({ _id: invoiceRecord._id });
        if (adminUser) await User.deleteOne({ _id: adminUser._id });
        if (customer) await Customer.deleteOne({ _id: customer._id });
        if (company) await Company.deleteOne({ _id: company._id });
        if (companySettings) await CompanySettings.deleteOne({ _id: companySettings._id });

        // Delete PDF file if generated
        if (pdfPath && pdfPath !== '/fallback/path.pdf') {
            try {
                const fs = require('fs');
                const path = require('path');
                const absolutePdfPath = path.join(__dirname, '..', pdfPath);
                if (fs.existsSync(absolutePdfPath)) {
                    fs.unlinkSync(absolutePdfPath);
                }
            } catch (unlinkErr) {
                console.error('Failed to delete pdf invoice on rollback:', unlinkErr);
            }
        }

        // Propagate error to user
        return next(new AppError(`Registration and activation failed: ${err.message || 'Email sending failed.'}`, 400));
    }
});

/**
 * Login B2B Customer portal
 */
exports.login = asyncHandler(async (req, res, next) => {
    // Actively purge legacy generic cookies from browser state
    res.clearCookie('token', { path: '/' });
    res.clearCookie('role', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });

    const { email, password } = req.body;

    if (!email || !password) {
        throw new AppError('Email and password are required', 400);
    }

    const sanitizedEmail = email.toLowerCase().trim();
    const customer = await Customer.findOne({ email: sanitizedEmail }).select('+password');

    if (!customer || !(await customer.comparePassword(password))) {
        throw new AppError('Invalid email or password', 401);
    }

    // Update lastLogin timestamp (bypassing pre-save validation since password is not modified)
    customer.lastLogin = new Date();
    await customer.save({ validateBeforeSave: false });

    const tokenPayload = {
        id: customer._id.toString(),
        userId: customer._id.toString(),
        scope: 'customer'
    };

    // Sign B2B customer JWT access token and refresh token
    const accessToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '1d' });
    const refreshToken = jwt.sign(tokenPayload, JWT_SECRET, { expiresIn: '7d' });

    // Set cookies as customer_token
    setCustomerAuthCookies(res, accessToken, refreshToken);

    res.status(200).json({
        success: true,
        message: 'Workspace login successful',
        accessToken,
        customer: customer.toJSON()
    });
});

/**
 * Logout B2B Customer
 */
exports.logout = asyncHandler(async (req, res, next) => {
    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        path: '/'
    };

    // Purge customer and legacy cookies
    res.cookie('customer_token', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('customer_refreshToken', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('token', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('refreshToken', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('role', '', { ...cookieOptions, maxAge: 0 });

    res.status(200).json({
        success: true,
        message: 'Logged out of workspace successfully'
    });
});

/**
 * Get active customer profile
 */
exports.getProfile = asyncHandler(async (req, res, next) => {
    // Support req.customer (assigned by protectCustomer) or fallback req.user (assigned by generic authenticate)
    const customerId = req.customer?.id || req.user?.id;
    const customer = await Customer.findById(customerId);
    if (!customer) throw new AppError('Customer not found', 404);
    
    // Fetch count of all employee/hr users (excluding admins) belonging to this customer
    const employeeCount = await User.countDocuments({
        organizationId: customer._id
    });
    const customerJson = customer.toJSON();
    customerJson.employeeCount = employeeCount;
    
    res.status(200).json({
        success: true,
        customer: customerJson
    });
});

/**
 * Purchase employee expansion add-on
 */
exports.buyAddon = asyncHandler(async (req, res, next) => {
    const customerId = req.customer?.id || req.user?.id;
    const customer = await Customer.findById(customerId);
    if (!customer) throw new AppError('Customer not found', 404);

    if (customer.subscriptionStatus !== 'Active') {
        throw new AppError('An active subscription is required to purchase add-ons', 400);
    }

    if (customer.subscriptionPlan === 'Professional') {
        throw new AppError('Add-ons are not available for the Professional plan. The Professional plan already allows up to 250 employees.', 400);
    }

    if (customer.subscriptionPlan === 'Enterprise') {
        throw new AppError('Add-ons are not available for the Enterprise plan, which supports unlimited employees.', 400);
    }

    const { slots } = req.body;
    const tier = ADDON_TIERS[slots];
    if (!tier) {
        throw new AppError('Invalid add-on slot selection. Choose 10, 25, or 50 slots.', 400);
    }

    const currentAddonSlots = customer.addonSlots || 0;
    const baseLimit = 50; // Growth plan base limit
    
    if (baseLimit + currentAddonSlots + tier.slots > 250) {
        throw new AppError('Cannot purchase add-on. Total employee capacity cannot exceed 250. Please upgrade to Professional or Enterprise.', 400);
    }

    // Generate a simulated transaction ID
    const transactionId = `pay_addon_${Math.random().toString(36).substring(2, 12)}`;

    customer.addons.push({
        name: tier.name,
        slots: tier.slots,
        price: tier.price,
        purchaseDate: new Date(),
        transactionId
    });

    customer.addonSlots = currentAddonSlots + tier.slots;
    customer.amountPaid = (customer.amountPaid || 0) + tier.price;

    await customer.save();

    const employeeCount = await User.countDocuments({
        organizationId: customer._id
    });
    const customerJson = customer.toJSON();
    customerJson.employeeCount = employeeCount;

    res.status(200).json({
        success: true,
        message: 'Add-on purchased successfully',
        customer: customerJson
    });
});

/**
 * Update/Renew subscription plan for an existing Customer
 */
exports.changePlan = asyncHandler(async (req, res, next) => {
    const customerId = req.customer?.id || req.user?.id;
    const customer = await Customer.findById(customerId);
    if (!customer) throw new AppError('Customer not found', 404);

    const { planId, billingCycle } = req.body;
    const selectedPlan = plans.find(p => p.id === planId);
    if (!selectedPlan) {
        throw new AppError('Invalid plan selected.', 400);
    }

    const formattedBillingCycle = billingCycle && billingCycle.toLowerCase() === 'yearly' ? 'Yearly' : 'Monthly';
    
    let priceINR = selectedPlan.priceINR;
    if (formattedBillingCycle === 'Yearly') {
        priceINR = selectedPlan.yearlyPriceINR;
    }

    // Update customer subscription dates and details
    const now = new Date();
    const expiryDate = new Date();
    if (formattedBillingCycle === 'Yearly') {
        expiryDate.setFullYear(expiryDate.getFullYear() + 1);
    } else {
        expiryDate.setMonth(expiryDate.getMonth() + 1);
    }

    customer.subscriptionPlan = planId;
    customer.subscriptionStatus = 'Active';
    customer.isFreeTrial = false;
    customer.trialStartDate = null;
    customer.trialExpiryDate = null;
    customer.purchaseDate = now;
    customer.startDate = now;
    customer.expiryDate = expiryDate;
    customer.amountPaid = priceINR;
    customer.billingCycle = formattedBillingCycle;
    customer.paymentStatus = 'Paid';
    customer.transactionId = `pay_${Math.random().toString(36).substring(2, 12)}`;

    if (!customer.planHistory) {
        customer.planHistory = [];
    }
    customer.planHistory.push({
        plan: planId,
        billingCycle: formattedBillingCycle,
        price: priceINR,
        purchaseDate: now,
        expiryDate: expiryDate,
        transactionId: customer.transactionId,
        status: 'Paid'
    });

    await customer.save();

    // Also sync the plan to the Company record
    const company = await Company.findOne({ customerId: customer._id });
    if (company) {
        company.plan = planId;
        await company.save();
    }

    // Refresh count for response
    const employeeCount = company ? await User.countDocuments({
        organizationId: company._id
    }) : 0;
    
    const customerJson = customer.toJSON();
    customerJson.employeeCount = employeeCount;

    res.status(200).json({
        success: true,
        message: `Plan changed successfully to ${planId}`,
        customer: customerJson
    });
});

