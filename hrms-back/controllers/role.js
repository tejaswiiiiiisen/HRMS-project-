const Role = require('../models/Role');
const rbacService = require('../services/rbacService');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { PERMISSIONS, CATEGORIES } = require('../config/permissions');

// Get all roles for the tenant (including system roles)
exports.getRoles = asyncHandler(async (req, res, next) => {
    const roles = await Role.find({
        $or: [
            { organizationId: req.user.organizationId },
            { organizationId: null } // System default roles
        ]
    }).lean();

    res.status(200).json({
        success: true,
        data: roles
    });
});

// Get all available system permission keys grouped by category for dynamic rendering
exports.getPermissionsList = asyncHandler(async (req, res, next) => {
    res.status(200).json({
        success: true,
        data: {
            categories: CATEGORIES,
            permissions: PERMISSIONS
        }
    });
});

// Create custom role (Super Admin only)
exports.createRole = asyncHandler(async (req, res, next) => {
    const { name, description, permissions } = req.body;

    if (!name) {
        throw new AppError('Role name is required', 400);
    }

    const normalizedName = name.trim().toLowerCase();
    
    // System role check
    const systemRoles = ['superadmin', 'admin', 'hr', 'employee'];
    if (systemRoles.includes(normalizedName)) {
        throw new AppError('Cannot create custom roles overriding reserved system role names', 400);
    }

    // Check duplicate custom role in organization
    const existingRole = await Role.findOne({
        name: normalizedName,
        organizationId: req.user.organizationId
    });

    if (existingRole) {
        throw new AppError(`A custom role named "${name}" already exists in your organization`, 400);
    }

    const newRole = await Role.create({
        name: normalizedName,
        description: description || '',
        permissions: permissions || [],
        isCustom: true,
        organizationId: req.user.organizationId
    });

    // Clear local RBAC cache
    rbacService.clearCache();

    res.status(201).json({
        success: true,
        message: 'Custom role created successfully',
        data: newRole
    });
});

// Update custom role (Super Admin only)
exports.updateRole = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const { description, permissions } = req.body;

    const role = await Role.findById(id);
    if (!role) {
        throw new AppError('Role not found', 404);
    }

    // Tenant isolation verification
    if (role.organizationId && role.organizationId.toString() !== req.user.organizationId) {
        throw new AppError('Access Denied: You do not have permissions to modify this role', 403);
    }

    // If it's a global default role (organizationId is null), we copy/fork it for this organization
    if (!role.organizationId) {
        // Find if we already have a tenant-specific override for this role
        let tenantRole = await Role.findOne({
            name: role.name,
            organizationId: req.user.organizationId
        });
        
        if (!tenantRole) {
            // Create a tenant-specific copy
            tenantRole = new Role({
                name: role.name,
                description: description !== undefined ? description : role.description,
                permissions: permissions !== undefined ? permissions : role.permissions,
                isCustom: false,
                organizationId: req.user.organizationId
            });
        } else {
            if (description !== undefined) tenantRole.description = description;
            if (permissions !== undefined) tenantRole.permissions = permissions;
        }
        
        await tenantRole.save();
        rbacService.clearCache();
        
        return res.status(200).json({
            success: true,
            message: `Overrode system default role "${role.name}" for your organization`,
            data: tenantRole
        });
    }

    if (!role.isCustom) {
        throw new AppError('Cannot modify system default roles', 400);
    }

    if (description !== undefined) role.description = description;
    if (permissions !== undefined) role.permissions = permissions;

    await role.save();

    // Clear local RBAC cache
    rbacService.clearCache();

    res.status(200).json({
        success: true,
        message: 'Custom role updated successfully',
        data: role
    });
});

// Delete custom role (Super Admin only)
exports.deleteRole = asyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const role = await Role.findById(id);
    if (!role) {
        throw new AppError('Role not found', 404);
    }

    // Tenant isolation verification
    if (role.organizationId && role.organizationId.toString() !== req.user.organizationId) {
        throw new AppError('Access Denied: You do not have permissions to delete this role', 403);
    }

    if (!role.isCustom) {
        throw new AppError('Cannot delete system default roles', 400);
    }

    // Verify no users are currently assigned to this role
    const User = require('../models/User');
    const usersCount = await User.countDocuments({
        role: role.name,
        organizationId: req.user.organizationId
    });

    if (usersCount > 0) {
        throw new AppError(`Cannot delete role. There are ${usersCount} users currently assigned to this role.`, 400);
    }

    await Role.findByIdAndDelete(id);

    // Clear local RBAC cache
    rbacService.clearCache();

    res.status(200).json({
        success: true,
        message: 'Custom role deleted successfully'
    });
});
