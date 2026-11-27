const CompanySettings = require('../models/CompanySettings');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AuditLog = require('../models/AuditLog');
const AppError = require('../utils/AppError');
const crypto = require('crypto');

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const parseUserAgent = (uaString) => {
    if (!uaString) return { browser: 'Unknown', os: 'Unknown', device: 'Unknown' };

    let os = 'Unknown OS';
    if (/Windows/i.test(uaString)) os = 'Windows';
    else if (/Macintosh|Mac OS X/i.test(uaString)) os = 'macOS';
    else if (/Linux/i.test(uaString)) os = 'Linux';
    else if (/Android/i.test(uaString)) os = 'Android';
    else if (/iPhone|iPad|iPod/i.test(uaString)) os = 'iOS';

    let browser = 'Unknown Browser';
    if (/Chrome/i.test(uaString) && !/Edge|Edg/i.test(uaString)) browser = 'Chrome';
    else if (/Safari/i.test(uaString) && !/Chrome/i.test(uaString)) browser = 'Safari';
    else if (/Firefox/i.test(uaString)) browser = 'Firefox';
    else if (/Edge|Edg/i.test(uaString)) browser = 'Edge';

    let device = 'Desktop';
    if (/Mobile|Android|iPhone|iPad|iPod/i.test(uaString)) device = 'Mobile';

    return { browser, os, device };
};

const validatePasswordStrength = (password) => {
    const minLength = 8;
    const hasUppercase = /[A-Z]/.test(password);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(password);
    return password.length >= minLength && hasUppercase && hasSpecialChar;
};

/**
 * Fetches the personal settings for the logged-in user.
 */
exports.getUserPreferences = async (userId) => {
    const user = await User.findById(userId).select('profile.settings').lean();
    if (!user) throw new AppError('User not found', 404);

    return user.profile?.settings || {};
};

/**
 * Updates personal settings (like notification toggles or theme preferences).
 */
exports.updateUserPreferences = async (userId, payload) => {
    const user = await User.findById(userId);
    if (!user) throw new AppError('User not found', 404);

    // Ensure the nested objects exist
    if (!user.profile) user.profile = {};
    if (!user.profile.settings) user.profile.settings = {};

    // Safely merge the preferences
    Object.assign(user.profile.settings, payload);

    await user.save();
    return user.profile.settings;
};

/**
 * Fetches global company configurations. Seeds defaults if the DB is empty.
 */
exports.getCompanySettings = async (organizationId) => {
    let orgId = organizationId;
    if (typeof organizationId === 'object') {
        orgId = null;
    }
    const query = orgId ? { organizationId: orgId } : { organizationId: null };
    
    let settings;
    try {
        settings = await CompanySettings.findOne(query).lean();
    } catch (err) {
        console.error('⚠️ Database connection offline/error while fetching company settings. Falling back to default settings:', err.message);
        return {
            organizationId: orgId || null,
            companyName: 'HRMS Enterprise',
            timezone: 'UTC',
            attendance: { workDayStart: '09:00', workDayEnd: '17:00', lateGracePeriodMinutes: 15 },
            roles: ['employee', 'manager', 'hr', 'admin'],
            departments: ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'],
            address: '',
            country: '',
            state: '',
            district: '',
            city: '',
            zipCode: '',
            brandColor: '#3B82F6'
        };
    }

    if (!settings) {
        let companyName = 'HRMS Enterprise';
        if (orgId) {
            const Company = require('../models/Company');
            const company = await Company.findById(orgId);
            if (company) {
                companyName = company.companyName;
            }
        }
        // Seeding with your actual model fields
        try {
            settings = await CompanySettings.create({
                organizationId: orgId || null,
                companyName: companyName,
                timezone: 'UTC',
                attendance: { workDayStart: '09:00', workDayEnd: '17:00', lateGracePeriodMinutes: 15 },
                roles: ['employee', 'manager', 'hr', 'admin'],
                departments: ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'],
                address: '',
                country: '',
                state: '',
                district: '',
                city: '',
                zipCode: ''
            });
        } catch (createErr) {
            console.error('⚠️ Failed to seed default company settings:', createErr.message);
            return {
                organizationId: orgId || null,
                companyName: companyName,
                timezone: 'UTC',
                attendance: { workDayStart: '09:00', workDayEnd: '17:00', lateGracePeriodMinutes: 15 },
                roles: ['employee', 'manager', 'hr', 'admin'],
                departments: ['HR', 'Engineering', 'Marketing', 'Sales', 'Finance'],
                address: '',
                country: '',
                state: '',
                district: '',
                city: '',
                zipCode: '',
                brandColor: '#3B82F6'
            };
        }
    }

    let settingsObj = settings;
    if (settings && typeof settings.toObject === 'function') {
        settingsObj = settings.toObject();
    }

    if (settingsObj) {
        if (orgId) {
            const Company = require('../models/Company');
            const company = await Company.findById(orgId).lean();
            if (company) {
                settingsObj.isActive = company.isActive !== false;
            } else {
                settingsObj.isActive = true;
            }
        } else {
            settingsObj.isActive = true;
        }

        // Attach subscription status dynamically
        const { getSubscriptionStatusForOrganization } = require('../utils/subscriptionStatus');
        settingsObj.subscription = await getSubscriptionStatusForOrganization(orgId);
    }

    return settingsObj;
};

/**
 * Updates company-wide settings securely.
 */
exports.updateCompanySettings = async (organizationId, payload, file) => {
    let orgId = organizationId;
    let actualPayload = payload;
    let actualFile = file;

    // Backward compatibility for legacy tests calling (payload, file)
    if (organizationId && typeof organizationId === 'object' && !payload && !file) {
        orgId = null;
        actualPayload = organizationId;
        actualFile = null;
    }

    const query = orgId ? { organizationId: orgId } : { organizationId: null };
    let settings = await CompanySettings.findOne(query);
    if (!settings) {
        let companyName = 'HRMS Enterprise';
        if (orgId) {
            const Company = require('../models/Company');
            const company = await Company.findById(orgId);
            if (company) {
                companyName = company.companyName;
            }
        }
        settings = new CompanySettings({ organizationId: orgId || null, companyName });
    }

    // 30-Day Lock validation removed (allowed anytime)

    if (actualPayload.companyName) settings.companyName = actualPayload.companyName;
    if (actualPayload.timezone) settings.timezone = actualPayload.timezone;
    if (actualPayload.currency) settings.currency = actualPayload.currency;
    if (actualPayload.brandColor) settings.brandColor = actualPayload.brandColor;
    if (actualPayload.dateFormat) settings.dateFormat = actualPayload.dateFormat;
    
    if (actualPayload.address !== undefined) settings.address = actualPayload.address;
    if (actualPayload.country !== undefined) settings.country = actualPayload.country;
    if (actualPayload.state !== undefined) settings.state = actualPayload.state;
    if (actualPayload.district !== undefined) settings.district = actualPayload.district;
    if (actualPayload.city !== undefined) settings.city = actualPayload.city;
    if (actualPayload.zipCode !== undefined) settings.zipCode = actualPayload.zipCode;

    if (actualPayload.attendance) {
        settings.attendance = { ...settings.attendance.toObject(), ...actualPayload.attendance };
    }
    if (actualPayload.payroll) {
        settings.payroll = { ...settings.payroll.toObject(), ...actualPayload.payroll };
    }
    if (actualPayload.leave) {
        try {
            const newLeaveSettings = typeof actualPayload.leave === 'string' ? JSON.parse(actualPayload.leave) : actualPayload.leave;
            const newQuota = newLeaveSettings.defaultAnnualLeaveQuota;

            settings.leave = { 
                ...settings.leave.toObject(), 
                ...newLeaveSettings
            };

            if (newQuota !== undefined) {
                // Update all users in this organization with the adjusted quota
                const Leave = require('../models/Leave');
                const users = await User.find({ organizationId: orgId || null });
                for (const u of users) {
                    const currentYear = new Date().getFullYear();
                    const startOfYear = new Date(currentYear, 0, 1);
                    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);

                    // Fetch approved paid leaves for this user in the current year
                    const approvedLeaves = await Leave.find({
                        user: u._id,
                        status: 'Approved',
                        startDate: { $gte: startOfYear, $lte: endOfYear }
                    });

                    const paidLeavesTaken = approvedLeaves.reduce((sum, l) => sum + (l.paidDays || 0), 0);
                    const newBalance = Math.max(0, newQuota - paidLeavesTaken);
                    
                    if (!u.profile) u.profile = {};
                    if (!u.profile.financial) u.profile.financial = {};
                    u.profile.financial.paidLeaveBalance = newBalance;
                    u.markModified('profile.financial');
                    await u.save();
                }
            }
        } catch (e) {
            console.error('Failed to parse or update leave settings:', e);
            settings.leave = { ...settings.leave.toObject(), ...actualPayload.leave };
        }
    }

    if (actualPayload.roles !== undefined) {
        try {
            settings.roles = Array.isArray(actualPayload.roles) 
                ? actualPayload.roles 
                : typeof actualPayload.roles === 'string'
                    ? JSON.parse(actualPayload.roles)
                    : actualPayload.roles;
        } catch (e) {
            settings.roles = actualPayload.roles; // fallback if already parsed or simple string
        }
    }
    if (actualPayload.departments !== undefined) {
        try {
            settings.departments = Array.isArray(actualPayload.departments) 
                ? actualPayload.departments 
                : typeof actualPayload.departments === 'string'
                    ? JSON.parse(actualPayload.departments)
                    : actualPayload.departments;
        } catch (e) {
            settings.departments = actualPayload.departments; // fallback
        }
    }

    if (actualFile) {
        settings.companyLogoUrl = actualFile.path.replace(/\\/g, '/'); // Matches companyLogoUrl in model
    } else if (actualPayload && actualPayload.removeLogo === 'true') {
        settings.companyLogoUrl = '';
    }

    await settings.save();
    
    let settingsObj = settings.toObject();
    settingsObj.isActive = true;
    if (orgId) {
        const Company = require('../models/Company');
        const company = await Company.findById(orgId).lean();
        if (company) {
            settingsObj.isActive = company.isActive !== false;
        }
    }
    const { getSubscriptionStatusForOrganization } = require('../utils/subscriptionStatus');
    settingsObj.subscription = await getSubscriptionStatusForOrganization(orgId);
    return settingsObj;
};

/**
 * Fetches active sessions for the user
 */
exports.getActiveSessions = async (userId, currentRefreshToken) => {
    const sessions = await RefreshToken.find({
        user: userId,
        isRevoked: false,
        expiresAt: { $gt: new Date() }
    }).sort({ createdAt: -1 }).lean();

    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;

    return sessions.map(session => {
        const { browser, os, device } = parseUserAgent(session.userAgent);
        return {
            id: session._id.toString(),
            ipAddress: session.ipAddress || '127.0.0.1',
            device: `${device} (${os})`,
            browser: browser,
            location: session.ipAddress === '127.0.0.1' || session.ipAddress === '::1' ? 'Localhost' : 'Local HRMS Network',
            isCurrent: session.tokenHash === currentHash,
            createdAt: session.createdAt
        };
    });
};

/**
 * Revokes all sessions except the current one
 */
exports.revokeOtherSessions = async (userId, currentRefreshToken) => {
    const currentHash = currentRefreshToken ? hashToken(currentRefreshToken) : null;
    const query = {
        user: userId,
        isRevoked: false
    };

    if (currentHash) {
        query.tokenHash = { $ne: currentHash };
    }

    await RefreshToken.updateMany(query, {
        isRevoked: true,
        revokedAt: new Date()
    });
};

/**
 * Searches active employees (admin override search)
 */
exports.searchEmployees = async (query) => {
    if (!query) return [];
    const searchRegex = new RegExp(query, 'i');
    return User.find({
        isActive: true,
        $or: [
            { name: searchRegex },
            { email: searchRegex },
            { employeeId: searchRegex }
        ]
    })
    .select('_id name email employeeId role')
    .limit(10)
    .lean();
};

/**
 * Admin override password update
 */
exports.adminPasswordOverride = async (adminId, targetUserId, newPassword, reqInfo) => {
    // 1. Enforce strict validation (min 8 chars, 1 uppercase, 1 special character)
    if (!validatePasswordStrength(newPassword)) {
        throw new AppError('Password must be at least 8 characters, include at least 1 uppercase letter and 1 special character.', 400);
    }

    // 2. Fetch admin user info for audit details
    const adminUser = await User.findById(adminId);
    if (!adminUser || !['admin', 'superadmin'].includes(adminUser.role)) {
        throw new AppError('Unauthorized: Administrative credentials required.', 403);
    }

    // 3. Find and update target user
    const targetUser = await User.findById(targetUserId);
    if (!targetUser) {
        throw new AppError('Target employee not found.', 404);
    }

    // Assign plain password (pre-save hook hashes it automatically)
    targetUser.password = newPassword;
    await targetUser.save();

    // 4. Create Audit Log entry
    await AuditLog.create({
        action: 'ADMIN_PASSWORD_OVERRIDE',
        performedBy: adminId,
        targetUser: targetUserId,
        details: `Admin [${adminUser.name}] changed password for User [${targetUser.name}]`,
        ipAddress: reqInfo.ip,
        userAgent: reqInfo.userAgent
    });

    return { success: true };
};