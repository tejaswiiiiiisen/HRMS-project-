/**
 * Returns subscription health for a customer workspace record.
 */
function getSubscriptionStatus(customer) {
    if (!customer) {
        return {
            isActive: true,
            isExpired: false,
            isTrialExpired: false,
            reason: null,
            plan: 'Enterprise',
            status: 'Active',
            expiryDate: new Date('2099-12-31'),
            isFreeTrial: false,
        };
    }

    const now = new Date();
    const isExpired = Boolean(customer.expiryDate && now > new Date(customer.expiryDate));
    const isTrialExpired = Boolean(
        customer.isFreeTrial &&
        customer.trialExpiryDate &&
        now > new Date(customer.trialExpiryDate)
    );
    const isInactive = customer.subscriptionStatus === 'Canceled' || customer.subscriptionStatus === 'Past_Due';
    const isBlocked = isInactive || isExpired || isTrialExpired;

    let reason = null;
    if (isTrialExpired || (customer.isFreeTrial && isExpired)) {
        reason = 'trial_expired';
    } else if (isExpired || isInactive) {
        reason = 'plan_expired';
    }

    return {
        isActive: !isBlocked,
        isExpired,
        isTrialExpired,
        isInactive,
        reason,
        plan: customer.subscriptionPlan || 'Enterprise',
        status: customer.subscriptionStatus || 'Active',
        expiryDate: customer.expiryDate || new Date('2099-12-31'),
        trialExpiryDate: customer.trialExpiryDate || null,
        isFreeTrial: customer.isFreeTrial || false,
    };
}

async function getSubscriptionStatusForOrganization(organizationId) {
    if (!organizationId) return getSubscriptionStatus(null);

    const Customer = require('../models/Customer');
    
    // 1. Try to find the Customer directly (if organizationId is Customer ID)
    let customer = await Customer.findById(organizationId).lean();
    
    // 2. If not found, look up Company to get organizationId reference
    if (!customer) {
        const Company = require('../models/Company');
        const company = await Company.findById(organizationId).lean();
        if (company && company.organizationId) {
            customer = await Customer.findById(company.organizationId).lean();
        }
    }
    
    return getSubscriptionStatus(customer);
}

module.exports = {
    getSubscriptionStatus,
    getSubscriptionStatusForOrganization,
};
