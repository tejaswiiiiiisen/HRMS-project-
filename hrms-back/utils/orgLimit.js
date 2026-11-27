const User = require('../models/User');
const Customer = require('../models/Customer');
const Company = require('../models/Company');
const AppError = require('./AppError');

/**
 * Helper to securely resolve a Customer record from an organizationId
 * which could be a Customer ID or a Company ID.
 */
const getCustomer = async (organizationId) => {
    let customer = await Customer.findById(organizationId);
    if (!customer) {
        const company = await Company.findById(organizationId).lean();
        if (company) {
            customer = await Customer.findById(company.organizationId);
        }
    }
    return customer;
};

/**
 * Checks if the organization has reached its employee seat limit.
 * Throws a 403 AppError if the limit is reached.
 */
exports.checkEmployeeLimit = async (organizationId) => {
    if (!organizationId) return; // Bypass if no organizationId (e.g. developer environment or standalone seeds)

    const customer = await getCustomer(organizationId);
    if (!customer) {
        throw new AppError('Customer workspace not found for this organization.', 404);
    }

    let baseLimit = 50;
    if (customer.subscriptionPlan === 'Professional') baseLimit = 250;
    if (customer.subscriptionPlan === 'Enterprise') baseLimit = Infinity;

    if (baseLimit === Infinity) return; // Enterprise has unlimited seats

    const totalLimit = baseLimit + (customer.addonSlots || 0);

    // Count all active and inactive employees (excluding admins)
    const activeCount = await User.countDocuments({
        organizationId
    });

    if (activeCount >= totalLimit) {
        throw new AppError('Your employee limit has been reached. Please purchase an Employee Add-on or upgrade your plan to add more employees.', 403);
    }
};

/**
 * Returns organization limit metrics (current active count, total capacity, remaining slots, usage percentage).
 */
exports.getOrgLimitDetails = async (organizationId) => {
    if (!organizationId) {
        return {
            currentCount: 0,
            totalCapacity: Infinity,
            limitReached: false,
            remainingSlots: Infinity,
            usagePercentage: 0
        };
    }

    const customer = await getCustomer(organizationId);
    if (!customer) {
        return {
            currentCount: 0,
            totalCapacity: Infinity,
            limitReached: false,
            remainingSlots: Infinity,
            usagePercentage: 0
        };
    }

    const customerPlan = customer.subscriptionPlan || 'Growth';
    let baseLimit = 50;
    if (customerPlan === 'Professional') baseLimit = 250;
    if (customerPlan === 'Enterprise') baseLimit = Infinity;

    const totalCapacity = baseLimit === Infinity ? Infinity : (baseLimit + (customer.addonSlots || 0));

    const currentCount = await User.countDocuments({
        organizationId
    });

    const limitReached = totalCapacity === Infinity ? false : currentCount >= totalCapacity;
    const remainingSlots = totalCapacity === Infinity ? Infinity : Math.max(0, totalCapacity - currentCount);
    const finalUsagePct = totalCapacity === Infinity ? 0 : Math.round((currentCount / totalCapacity) * 100);

    return {
        currentCount,
        totalCapacity,
        limitReached,
        remainingSlots,
        usagePercentage: finalUsagePct
    };
};
