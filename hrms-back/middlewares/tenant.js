const mongoose = require('mongoose');
const AppError = require('../utils/AppError');

/**
 * Middleware to check if the document loaded by the route ID parameter belongs to the requester's organization.
 */
exports.verifyTenantAccess = (modelsToCheck = []) => {
    return async (req, res, next) => {
        const resourceId = req.params.id;
        if (!resourceId) return next();

        const userOrgId = req.user?.organizationId;
        if (!userOrgId) {
            return next(new AppError('Access Denied: Tenant context is missing', 403));
        }

        try {
            for (const modelName of modelsToCheck) {
                const Model = mongoose.model(modelName);
                const document = await Model.findById(resourceId).select('organizationId').lean();
                
                if (document && document.organizationId) {
                    if (document.organizationId.toString() !== userOrgId.toString()) {
                        return next(new AppError('Access Denied: You do not have access to this resource.', 403));
                    }
                }
            }
            next();
        } catch (error) {
            next(error);
        }
    };
};

/**
 * Middleware that appends a tenant filter parameter to the request object for easy query construction.
 */
exports.tenantQueryIsolation = (req, res, next) => {
    if (req.user && req.user.organizationId) {
        req.tenantFilter = { organizationId: req.user.organizationId };
    } else {
        req.tenantFilter = {};
    }
    next();
};
