const Role = require('../models/Role');
const { PERMISSIONS } = require('../config/permissions');

// Memory Cache for User Roles
let rolesCache = {};

exports.clearCache = () => {
    rolesCache = {};
};

/**
 * Fetch permissions associated with a role name in a specific organization.
 * Fallback to system default roles if no custom tenant role exists.
 */
exports.getRolePermissions = async (roleName, organizationId) => {
    const normRole = roleName ? roleName.toLowerCase() : 'employee';
    const cacheKey = `${normRole}_${organizationId || 'system'}`;
    
    if (rolesCache[cacheKey]) {
        return rolesCache[cacheKey];
    }

    let role = null;
    
    if (organizationId) {
        role = await Role.findOne({ name: normRole, organizationId }).lean();
    }
    
    // Fallback to system defaults (where organizationId is null)
    if (!role) {
        role = await Role.findOne({ name: normRole, organizationId: null }).lean();
    }

    const permissions = role ? role.permissions : [];
    rolesCache[cacheKey] = permissions;
    return permissions;
};

/**
 * Helper to check if a specific role possesses a permission
 */
exports.checkPermission = async (roleName, organizationId, permissionKey) => {
    if (!roleName) return false;
    if (roleName.toLowerCase() === 'superadmin') return true;
    
    const permissions = await exports.getRolePermissions(roleName, organizationId);
    return permissions.includes(permissionKey);
};

/**
 * Seed default roles and their permissions (only system roles with organizationId: null)
 */
exports.seedDefaultRoles = async () => {
    const defaultRoles = [
        {
            name: 'superadmin',
            description: 'Organization Owner with all permissions',
            permissions: Object.keys(PERMISSIONS),
            isCustom: false
        },
        {
            name: 'admin',
            description: 'Workspace Administrator role',
            permissions: [
                'users:create_hr', 'users:update_hr', 'users:disable_hr',
                'users:create_employee', 'users:update_employee', 'users:disable_employee',
                'departments:create', 'departments:update',
                'designations:create', 'designations:update',
                'reports:attendance', 'reports:leave', 'reports:operational',
                'audit_logs:view', 'attendance:manage', 'leave_policies:manage',
                'announcements:manage', 'documents:manage'
            ],
            isCustom: false
        },
        {
            name: 'hr',
            description: 'Human Resources role',
            permissions: [
                'users:create_employee', 'users:update_employee', 'users:disable_employee',
                'onboarding:manage', 'documents:upload_all', 'leave:approve_reject',
                'attendance:approve_corrections', 'announcements:manage',
                'reports:hr', 'reports:attendance', 'reports:leave'
            ],
            isCustom: false
        },
        {
            name: 'employee',
            description: 'Standard employee role',
            permissions: [], // Basic permission fallback
            isCustom: false
        }
    ];

    for (const roleDef of defaultRoles) {
        await Role.findOneAndUpdate(
            { name: roleDef.name, organizationId: null },
            roleDef,
            { upsert: true, returnDocument: 'after' }
        );
    }
    
    // Invalidate local memory cache
    exports.clearCache();
    console.log('✅ Default system roles & permissions successfully seeded');
};
