const User = require('../models/User');
const Customer = require('../models/Customer');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const jwt = require('jsonwebtoken');
const { getSubscriptionStatus } = require('../utils/subscriptionStatus');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

/**
 * Protect Employee / HRMS Route Middleware
 */
exports.protectEmployee = asyncHandler(async (req, res, next) => {
    let token = req.cookies?.hrms_token || req.cookies?.token;

    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
        return next(new AppError('Not authorized, no employee token provided', 401));
    }

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        // Safety scope check: reject B2B customer scopes from employee actions
        if (decoded.scope === 'customer' || (decoded.scope && decoded.scope !== 'hrms')) {
            return next(new AppError('Access Denied: Invalid employee auth token scope', 403));
        }

        const user = await User.findById(decoded.id || decoded.userId)
            .select('name email role isActive passwordChangedAt organizationId')
            .lean();   

        if (!user) {
            res.clearCookie('hrms_token');
            res.clearCookie('token');
            return next(new AppError('User not found', 401));
        }
        if (!user.isActive) return next(new AppError('User account is inactive', 403));

        if (user.passwordChangedAt) {
            const changedTimestamp = parseInt(user.passwordChangedAt.getTime() / 1000, 10);
            if (decoded.iat < changedTimestamp) {
                res.clearCookie('hrms_token');
                res.clearCookie('token');
                return next(new AppError('User recently changed password! Please log in again.', 401));
            }
        }

        if (user.organizationId) {
            const Company = require('../models/Company');
            const company = await Company.findById(user.organizationId).lean();
            if (company && company.isActive === false && user.role.toLowerCase() !== 'superadmin') {
                res.clearCookie('hrms_token');
                res.clearCookie('token');
                return next(new AppError('Your organization workspace is deactivated.', 403));
            }
        }

        req.user = {
            id: user._id.toString(),
            name: user.name || '',
            email: user.email,
            role: user.role.toLowerCase(),
            organizationId: user.organizationId ? user.organizationId.toString() : null
        };
        next();
    } catch (error) {
        res.clearCookie('hrms_token');
        res.clearCookie('token');
        const isExpired = error.name === 'TokenExpiredError';
        return next(new AppError(isExpired ? 'Token has expired' : 'Invalid token', 401));
    }
});

// Alias for employee auth to prevent breaking other backend routes importing "authenticate"
exports.authenticate = exports.protectEmployee;

/**
 * Protect B2B Customer Portal Route Middleware
 */
exports.protectCustomer = asyncHandler(async (req, res, next) => {
    let token = req.cookies?.customer_token;

    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    // Fallback: Check if there is an hrms_token instead (e.g. admin accessing subscription management)
    if (!token) {
        token = req.cookies?.hrms_token || req.cookies?.token;
    }

    if (!token) {
        return next(new AppError('Not authorized, no customer token provided', 401));
    }
    let isHrmsFallback = false;
    try {
        const decoded = jwt.verify(token, JWT_SECRET);

        // If the token scope is hrms, treat it as fallback (HRMS user accessing subscription management)
        if (decoded.scope === 'hrms') {
            isHrmsFallback = true;
        }

        if (isHrmsFallback) {
            // Validate user and roles (must be superadmin or admin with subscription:manage to manage subscription)
            const user = await User.findById(decoded.id || decoded.userId).lean();
            if (!user) {
                return next(new AppError('User not found', 401));
            }
            const userRole = user.role?.toLowerCase();
            if (userRole !== 'superadmin') {
                return next(new AppError('Access Denied: Insufficient permissions to manage subscription', 403));
            }
            if (!user.organizationId) {
                if (userRole === 'superadmin' || userRole === 'admin') {
                    const matchedCustomer = await Customer.findOne({ email: user.email.toLowerCase() }).lean();
                    if (matchedCustomer) {
                        user.organizationId = matchedCustomer._id;
                    } else {
                        const Company = require('../models/Company');
                        const matchedCompany = await Company.findOne({ email: user.email.toLowerCase() }).lean();
                        if (matchedCompany && matchedCompany.organizationId) {
                            user.organizationId = matchedCompany.organizationId;
                        } else {
                            const firstCustomer = await Customer.findOne().lean();
                            if (firstCustomer) {
                                user.organizationId = firstCustomer._id;
                            } else {
                                const firstCompany = await Company.findOne().lean();
                                if (firstCompany && firstCompany.organizationId) {
                                    user.organizationId = firstCompany.organizationId;
                                } else {
                                    // AUTO-HEAL: Create a default B2B Customer and Company on the fly
                                    console.log("⚠️ No Customer/Company found in DB. Creating a default workspace...");
                                    const defaultCustomer = await Customer.create({
                                        name: 'System Workspace Owner',
                                        email: user.email.toLowerCase(),
                                        companyName: 'HRMS Enterprise',
                                        subscriptionPlan: 'Enterprise',
                                        subscriptionStatus: 'Active',
                                        amountPaid: 0,
                                        billingCycle: 'Monthly',
                                        paymentStatus: 'Paid',
                                        password: 'dummy-password-not-used'
                                    });
                                    const defaultCompany = await Company.create({
                                        companyName: 'HRMS Enterprise',
                                        email: user.email.toLowerCase(),
                                        adminName: user.name || 'System Admin',
                                        plan: 'Enterprise',
                                        organizationId: defaultCustomer._id
                                    });
                                    user.organizationId = defaultCustomer._id;
                                    console.log("⭐ Successfully auto-created default workspace!");
                                }
                            }
                        }
                    }
                    if (user.organizationId) {
                        await User.updateOne({ _id: user._id }, { $set: { organizationId: user.organizationId } });
                        console.log(`⚠️ Healed and persisted missing organizationId for user: ${user.email} -> ${user.organizationId}`);
                    }
                }
            }
            if (!user.organizationId) {
                return next(new AppError('User organization not found', 400));
            }
            
            const Company = require('../models/Company');
            // Try looking up company by its organizationId (which matches customer/user organizationId)
            let company = await Company.findOne({ organizationId: user.organizationId }).lean();
            if (!company) {
                company = await Company.findById(user.organizationId).lean();
            }
            if (!company) {
                const customer = await Customer.findById(user.organizationId).lean();
                if (customer) {
                    console.log(`⚠️ Auto-creating missing Company workspace for customer: ${customer.companyName}`);
                    const newCompany = await Company.create({
                        companyName: customer.companyName,
                        email: customer.email,
                        adminName: customer.name || 'System Admin',
                        plan: customer.subscriptionPlan || 'Enterprise',
                        organizationId: customer._id
                    });
                    company = newCompany.toObject ? newCompany.toObject() : newCompany;
                } else {
                    // Neither company nor customer exists for this user's organizationId!
                    // Let's find any customer in the DB, or create a default one
                    let fallbackCustomer = await Customer.findOne().lean();
                    if (!fallbackCustomer) {
                        console.log("⚠️ No Customer found in DB. Creating a default customer...");
                        const newCustomer = await Customer.create({
                            name: 'System Workspace Owner',
                            email: user.email.toLowerCase(),
                            companyName: 'HRMS Enterprise',
                            subscriptionPlan: 'Enterprise',
                            subscriptionStatus: 'Active',
                            amountPaid: 0,
                            billingCycle: 'Monthly',
                            paymentStatus: 'Paid',
                            password: 'dummy-password-not-used'
                        });
                        fallbackCustomer = newCustomer.toObject ? newCustomer.toObject() : newCustomer;
                    }

                    // Now find or create company for fallbackCustomer
                    let fallbackCompany = await Company.findOne({ organizationId: fallbackCustomer._id }).lean();
                    if (!fallbackCompany) {
                        const newCompany = await Company.create({
                            companyName: fallbackCustomer.companyName,
                            email: fallbackCustomer.email,
                            adminName: fallbackCustomer.name || 'System Admin',
                            plan: fallbackCustomer.subscriptionPlan || 'Enterprise',
                            organizationId: fallbackCustomer._id
                        });
                        fallbackCompany = newCompany.toObject ? newCompany.toObject() : newCompany;
                    }

                    // Update user's organizationId to this fallback customer
                    await User.updateOne({ _id: user._id }, { $set: { organizationId: fallbackCustomer._id } });
                    user.organizationId = fallbackCustomer._id;
                    company = fallbackCompany;
                    console.log(`⭐ Auto-healed both customer and company workspace for user: ${user.email}`);
                }
            }
            
            const customerId = company.organizationId || company.customerId || user.organizationId;
            let customer = await Customer.findById(customerId).lean();
            if (!customer) {
                // Safe healing if customer is missing
                const fallbackCustomer = await Customer.findOne().lean();
                if (fallbackCustomer) {
                    customer = fallbackCustomer;
                } else {
                    return next(new AppError('Customer workspace not found for this organization', 404));
                }
            }

            req.customer = {
                id: customer._id.toString(),
                email: customer.email,
                companyName: customer.companyName
            };
            return next();
        }

        const customer = await Customer.findById(decoded.id || decoded.userId).lean();

        if (!customer) {
            return next(new AppError('Customer workspace not found', 401));
        }

        req.customer = {
            id: customer._id.toString(),
            email: customer.email,
            companyName: customer.companyName
        };
        next();
    } catch (error) {
        const isExpired = error.name === 'TokenExpiredError';
        return next(new AppError(isExpired ? 'Token has expired' : 'Invalid token', 401));
    }
});

/**
 * Authorization role shield for employees
 */
exports.authorize = (...allowedRoles) => {
    const normalizedAllowedRoles = allowedRoles.map(role => role.toLowerCase());
    return (req, res, next) => {
        if (!req.user || !req.user.role) {
            return next(new AppError('Authentication context missing', 401));
        }
        
        // Super Admin has all access and bypasses role checks
        if (req.user.role === 'superadmin') {
            return next();
        }

        if (!normalizedAllowedRoles.includes(req.user.role)) {
            return next(new AppError('Access denied. Insufficient permissions to access this resource.', 403));
        }
        next();
    };
};

/**
 * Fine-grained permission verification gate
 */
exports.requirePermission = (requiredPermission) => {
    const rbacService = require('../services/rbacService');
    return async (req, res, next) => {
        if (!req.user || !req.user.role) {
            return next(new AppError('Authentication context missing', 401));
        }

        // Super Admin has all permissions automatically
        if (req.user.role === 'superadmin') {
            return next();
        }

        try {
            const hasAccess = await rbacService.checkPermission(req.user.role, req.user.organizationId, requiredPermission);
            if (!hasAccess) {
                return next(new AppError(`Access denied. Missing required permission: ${requiredPermission}`, 403));
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

/**
 * Plan authorization shield for employees
 */
exports.checkPlan = (requiredPlan) => {
    return asyncHandler(async (req, res, next) => {
        if (!req.user || !req.user.organizationId) {
            return next(new AppError('Organization context missing', 400));
        }

        const Company = require('../models/Company');
        const company = await Company.findById(req.user.organizationId).lean();
        if (!company) {
            return next(new AppError('Company workspace not found', 404));
        }

        const Customer = require('../models/Customer');
        const customer = await Customer.findById(company.organizationId).lean();
        if (!customer) {
            return next(new AppError('Customer subscription not found', 404));
        }

        // Check if subscription status is active
        if (customer.subscriptionStatus !== 'Active') {
            return next(new AppError('Your organization subscription is not active. Please renew or purchase a subscription.', 403));
        }

        // Check expiry
        const subscriptionStatus = getSubscriptionStatus(customer);
        if (!subscriptionStatus.isActive) {
            const message = subscriptionStatus.reason === 'trial_expired'
                ? 'Your organization free trial has ended. Please upgrade your plan to continue.'
                : 'Your organization subscription has expired. Please upgrade or renew your plan.';
            return next(new AppError(message, 403));
        }

        const PLAN_LEVELS = {
            'Growth': 1,
            'Professional': 2,
            'Enterprise': 3
        };

        const userPlan = customer.subscriptionPlan || 'Growth';
        const userLevel = PLAN_LEVELS[userPlan] || 1;
        const requiredLevel = PLAN_LEVELS[requiredPlan] || 1;

        if (userLevel < requiredLevel) {
            return next(new AppError(`Access Denied: The ${requiredPlan} plan is required for this module. Your current plan is ${userPlan}.`, 403));
        }

        next();
    });
};