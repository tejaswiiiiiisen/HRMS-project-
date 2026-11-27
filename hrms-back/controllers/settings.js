const settingsService = require('../services/settingsService');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

// @desc    Get personal notification preferences
// @route   GET /api/settings/notifications
exports.getNotificationPrefs = asyncHandler(async (req, res, next) => {
    const preferences = await settingsService.getUserPreferences(req.user.id);
    res.status(200).json({ success: true, data: preferences });
});

// @desc    Update personal notification preferences
// @route   PUT /api/settings/notifications
exports.updateNotificationPrefs = asyncHandler(async (req, res, next) => {
    const preferences = await settingsService.updateUserPreferences(req.user.id, req.body);
    res.status(200).json({ success: true, data: preferences });
});

// @desc    Get Global Company Settings
// @route   GET /api/settings/company
exports.getCompanySettings = asyncHandler(async (req, res, next) => {
    let organizationId = null;

    // Check if token exists in request (cookies or authorization header)
    let token = req.cookies?.hrms_token || req.cookies?.token;
    if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
        token = req.headers.authorization.split(' ')[1];
    }

    if (token) {
        try {
            const jwt = require('jsonwebtoken');
            const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
            const decoded = jwt.verify(token, JWT_SECRET);
            
            // Decoded may contain user info. We can find user by ID.
            const User = require('../models/User');
            const user = await User.findById(decoded.id || decoded.userId).select('organizationId').lean();
            if (user && user.organizationId) {
                organizationId = user.organizationId.toString();
            }
        } catch (error) {
            // Ignore token verification errors as this is a public route fallback
        }
    }

    // Fallback if organizationId is in query params
    if (!organizationId && req.query.organizationId) {
        organizationId = req.query.organizationId;
    }

    // Or if req.user is already attached
    if (!organizationId && req.user && req.user.organizationId) {
        organizationId = req.user.organizationId;
    }

    const settings = await settingsService.getCompanySettings(organizationId);
    res.status(200).json({ success: true, data: settings });
});

// @desc    Update Company Settings (Branding/Info)
// @route   PUT /api/settings/company
// @access  Private (Admin)
exports.updateCompanySettings = asyncHandler(async (req, res, next) => {
    // Pass both the organizationId, body and the file from Multer to the service
    const settings = await settingsService.updateCompanySettings(req.user.organizationId, req.body, req.file);
    
    res.status(200).json({
        success: true,
        message: 'Company settings updated successfully',
        data: settings
    });
});

// @desc    Get Active Login Sessions
// @route   GET /api/settings/sessions
// @access  Private
exports.getActiveSessions = asyncHandler(async (req, res, next) => {
    const currentRefreshToken = req.cookies?.refreshToken;
    const sessions = await settingsService.getActiveSessions(req.user.id, currentRefreshToken);
    res.status(200).json({ success: true, data: sessions });
});

// @desc    Revoke Other Login Sessions
// @route   POST /api/settings/sessions/revoke-others
// @access  Private
exports.revokeOtherSessions = asyncHandler(async (req, res, next) => {
    const currentRefreshToken = req.cookies?.refreshToken;
    await settingsService.revokeOtherSessions(req.user.id, currentRefreshToken);
    res.status(200).json({ success: true, message: 'All other sessions successfully revoked.' });
});

// @desc    Search Active Employees
// @route   GET /api/settings/admin/search-users
// @access  Private (Admin Only)
exports.searchEmployees = asyncHandler(async (req, res, next) => {
    if (!['admin', 'superadmin'].includes(req.user.role)) {
        throw new AppError('Unauthorized: Administrative access required.', 403);
    }
    const results = await settingsService.searchEmployees(req.query.q);
    res.status(200).json({ success: true, data: results });
});

// @desc    Admin Password Override
// @route   POST /api/settings/admin/change-password
// @access  Private (Admin Only)
exports.adminPasswordOverride = asyncHandler(async (req, res, next) => {
    if (!['admin', 'superadmin'].includes(req.user.role)) {
        throw new AppError('Unauthorized: Administrative access required.', 403);
    }
    const { targetUserId, newPassword } = req.body;
    if (!targetUserId || !newPassword) {
        throw new AppError('Target user ID and new password are required.', 400);
    }

    const reqInfo = {
        ip: req.ip,
        userAgent: req.headers['user-agent']
    };

    await settingsService.adminPasswordOverride(req.user.id, targetUserId, newPassword, reqInfo);
    res.status(200).json({ success: true, message: 'Employee password successfully updated and audited.' });
});

// @desc    Deactivate/Reactivate Company Workspace
// @route   PUT /api/settings/company/deactivate
// @access  Private (Super Admin Only)
exports.updateCompanyDeactivation = asyncHandler(async (req, res, next) => {
    if (req.user.role.toLowerCase() !== 'superadmin') {
        throw new AppError('Unauthorized: Only Superadmin can manage organization activation.', 403);
    }
    const { isActive } = req.body;
    if (isActive === undefined) {
        throw new AppError('isActive state is required.', 400);
    }

    const Company = require('../models/Company');
    const company = await Company.findById(req.user.organizationId);
    if (!company) {
        throw new AppError('Company workspace not found', 404);
    }

    company.isActive = isActive;
    await company.save();

    // Log the audit event
    const AuditLog = require('../models/AuditLog');
    await AuditLog.create({
        organizationId: req.user.organizationId,
        actor: req.user.id,
        action: isActive ? 'ORGANIZATION_REACTIVATE' : 'ORGANIZATION_DEACTIVATE',
        details: `Organization workspace activation status updated to ${isActive ? 'Active' : 'Deactivated'}`,
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
    });

    res.status(200).json({
        success: true,
        message: `Organization workspace successfully ${isActive ? 'reactivated' : 'deactivated'}.`,
        data: { isActive: company.isActive }
    });
});