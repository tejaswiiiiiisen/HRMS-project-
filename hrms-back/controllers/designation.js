const Designation = require('../models/Designation');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Get all designations in user's organization
exports.getDesignations = asyncHandler(async (req, res, next) => {
    const designations = await Designation.find({
        organizationId: req.user.organizationId
    }).populate('departmentId', 'name').sort({ name: 1 }).lean();

    res.status(200).json({
        success: true,
        data: designations
    });
});

// Get designations by department
exports.getDesignationsByDepartment = asyncHandler(async (req, res, next) => {
    const { departmentId } = req.params;
    const designations = await Designation.find({
        departmentId,
        organizationId: req.user.organizationId
    }).sort({ name: 1 }).lean();

    res.status(200).json({
        success: true,
        data: designations
    });
});

// Create new designation (Super Admin & Admin only)
exports.createDesignation = asyncHandler(async (req, res, next) => {
    const { name, departmentId, description } = req.body;

    if (!name || !departmentId) {
        throw new AppError('Designation name and department ID are required', 400);
    }

    const trimmedName = name.trim();

    // Verify department exists and belongs to the same org
    const Department = require('../models/Department');
    const department = await Department.findById(departmentId);
    const deptOrgId = department ? (department.organizationId ? department.organizationId.toString() : null) : null;
    const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
    if (!department || deptOrgId !== userOrgId) {
        throw new AppError('Department not found or belongs to a different organization', 400);
    }

    // Check duplicate within same department and organization
    const existingDesg = await Designation.findOne({
        name: new RegExp(`^${trimmedName}$`, 'i'),
        departmentId,
        organizationId: req.user.organizationId
    });

    if (existingDesg) {
        throw new AppError(`A designation named "${trimmedName}" already exists in this department`, 400);
    }

    const designation = await Designation.create({
        name: trimmedName,
        departmentId,
        description: description || '',
        organizationId: req.user.organizationId
    });

    res.status(201).json({
        success: true,
        message: 'Designation created successfully',
        data: designation
    });
});

// Update designation (Super Admin & Admin only)
exports.updateDesignation = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const { name, departmentId, description } = req.body;

    const designation = await Designation.findById(id);
    if (!designation) {
        throw new AppError('Designation not found', 404);
    }

    // Verify tenant ownership
    const desgOrgId = designation.organizationId ? designation.organizationId.toString() : null;
    const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
    if (desgOrgId !== userOrgId) {
        throw new AppError('Access Denied: You do not have permissions to modify this designation', 403);
    }

    if (departmentId) {
        const Department = require('../models/Department');
        const department = await Department.findById(departmentId);
        const deptOrgId = department ? (department.organizationId ? department.organizationId.toString() : null) : null;
        const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
        if (!department || deptOrgId !== userOrgId) {
            throw new AppError('Department not found or belongs to a different organization', 400);
        }
        designation.departmentId = departmentId;
    }

    if (name) {
        const trimmedName = name.trim();
        const activeDeptId = departmentId || designation.departmentId;
        
        if (trimmedName.toLowerCase() !== designation.name.toLowerCase() || departmentId) {
            const duplicate = await Designation.findOne({
                name: new RegExp(`^${trimmedName}$`, 'i'),
                departmentId: activeDeptId,
                organizationId: req.user.organizationId,
                _id: { $ne: id }
            });
            if (duplicate) {
                throw new AppError(`A designation named "${trimmedName}" already exists in this department`, 400);
            }
        }
        designation.name = trimmedName;
    }

    if (description !== undefined) designation.description = description;

    await designation.save();

    res.status(200).json({
        success: true,
        message: 'Designation updated successfully',
        data: designation
    });
});

// Delete designation (Super Admin only)
exports.deleteDesignation = asyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const designation = await Designation.findById(id);
    if (!designation) {
        throw new AppError('Designation not found', 404);
    }

    // Verify tenant ownership
    const desgOrgId = designation.organizationId ? designation.organizationId.toString() : null;
    const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
    if (desgOrgId !== userOrgId) {
        throw new AppError('Access Denied: You do not have permissions to delete this designation', 403);
    }

    // Verify no employees are currently assigned to this designation
    const employeesCount = await User.countDocuments({
        'profile.employment.designation': designation.name,
        organizationId: req.user.organizationId
    });

    if (employeesCount > 0) {
        throw new AppError(`Cannot delete designation. There are ${employeesCount} employees currently assigned to this designation.`, 400);
    }

    await Designation.findByIdAndDelete(id);

    res.status(200).json({
        success: true,
        message: 'Designation deleted successfully'
    });
});
