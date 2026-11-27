const Department = require('../models/Department');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Get all departments for user's organization
exports.getDepartments = asyncHandler(async (req, res, next) => {
    const departments = await Department.find({
        organizationId: req.user.organizationId
    }).sort({ name: 1 }).lean();

    res.status(200).json({
        success: true,
        data: departments
    });
});

// Create new department (Super Admin & Admin only)
exports.createDepartment = asyncHandler(async (req, res, next) => {
    const { name, description } = req.body;

    if (!name) {
        throw new AppError('Department name is required', 400);
    }

    const trimmedName = name.trim();

    // Check duplicate
    const existingDept = await Department.findOne({
        name: new RegExp(`^${trimmedName}$`, 'i'),
        organizationId: req.user.organizationId
    });

    if (existingDept) {
        throw new AppError(`A department named "${trimmedName}" already exists in your organization`, 400);
    }

    const department = await Department.create({
        name: trimmedName,
        description: description || '',
        organizationId: req.user.organizationId
    });

    res.status(201).json({
        success: true,
        message: 'Department created successfully',
        data: department
    });
});

// Update department (Super Admin & Admin only)
exports.updateDepartment = asyncHandler(async (req, res, next) => {
    const { id } = req.params;
    const { name, description } = req.body;

    const department = await Department.findById(id);
    if (!department) {
        throw new AppError('Department not found', 404);
    }

    // Verify tenant ownership
    const deptOrgId = department.organizationId ? department.organizationId.toString() : null;
    const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
    if (deptOrgId !== userOrgId) {
        throw new AppError('Access Denied: You do not have permissions to modify this department', 403);
    }

    if (name) {
        const trimmedName = name.trim();
        if (trimmedName.toLowerCase() !== department.name.toLowerCase()) {
            const duplicate = await Department.findOne({
                name: new RegExp(`^${trimmedName}$`, 'i'),
                organizationId: req.user.organizationId,
                _id: { $ne: id }
            });
            if (duplicate) {
                throw new AppError(`A department named "${trimmedName}" already exists in your organization`, 400);
            }
        }
        department.name = trimmedName;
    }

    if (description !== undefined) department.description = description;

    await department.save();

    res.status(200).json({
        success: true,
        message: 'Department updated successfully',
        data: department
    });
});

// Delete department (Super Admin only)
exports.deleteDepartment = asyncHandler(async (req, res, next) => {
    const { id } = req.params;

    const department = await Department.findById(id);
    if (!department) {
        throw new AppError('Department not found', 404);
    }

    // Verify tenant ownership
    const deptOrgId = department.organizationId ? department.organizationId.toString() : null;
    const userOrgId = req.user.organizationId ? req.user.organizationId.toString() : null;
    if (deptOrgId !== userOrgId) {
        throw new AppError('Access Denied: You do not have permissions to delete this department', 403);
    }

    // Verify no designations or employees are assigned to this department
    const Designation = require('../models/Designation');
    const designationsCount = await Designation.countDocuments({ departmentId: id });
    if (designationsCount > 0) {
        throw new AppError(`Cannot delete department. There are ${designationsCount} designations currently linked to this department.`, 400);
    }

    const employeesCount = await User.countDocuments({
        'profile.employment.department': department.name,
        organizationId: req.user.organizationId
    });

    if (employeesCount > 0) {
        throw new AppError(`Cannot delete department. There are ${employeesCount} employees currently assigned to this department.`, 400);
    }

    await Department.findByIdAndDelete(id);

    res.status(200).json({
        success: true,
        message: 'Department deleted successfully'
    });
});
