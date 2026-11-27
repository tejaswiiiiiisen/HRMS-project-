const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Fetches all employees for the HR dashboard.
 */
exports.getAllEmployees = async (filters) => {
    const { role, team, isActive, organizationId } = filters;
    const queryFilter = {};
    if (organizationId) queryFilter.organizationId = organizationId;

    queryFilter.isActive = isActive !== undefined ? isActive === 'true' : true;
    
    if (role) {
        if (role.toLowerCase() === 'superadmin') {
            queryFilter.role = { $ne: 'superadmin' };
        } else {
            queryFilter.role = role;
        }
    } else {
        queryFilter.role = { $ne: 'superadmin' };
    }

    if (team) queryFilter['profile.employment.department'] = team; // Mapped to new schema structure

    return await User.find(queryFilter)
        .select('-password')
        .sort({ createdAt: -1 })
        .lean();
};

/**
 * HR-specific employee creation (Enforces Admin block).
 */
exports.createEmployee = async (payload) => {
    const { name, email, password, role = 'employee', team, profile } = payload;

    if (!name || !email || !password) {
        throw new AppError('Name, email, and password are required', 400);
    }

    const normalizedRole = role.toLowerCase();
    if (normalizedRole === 'admin') {
        throw new AppError('Security Violation: HR cannot create Admin users', 403);
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() });
    if (existingUser) {
        throw new AppError('User with this email already exists', 400);
    }

    // Verify employee limit
    const { checkEmployeeLimit } = require('../utils/orgLimit');
    await checkEmployeeLimit(payload.organizationId);

    const employee = await User.create({
        name,
        email: email.toLowerCase(),
        password,
        role: normalizedRole,
        organizationId: payload.organizationId,
        'profile.employment.department': team, // Aligning with schema
        profile
    });

    // We return a JSON representation that automatically strips the password per the User model's setup
    return employee.toJSON();
};

/**
 * Fetches a single employee for HR review.
 */
exports.getEmployeeById = async (employeeId, organizationId) => {
    const employee = await User.findById(employeeId).select('-password').lean();
    if (!employee) throw new AppError('Employee not found', 404);
    if (organizationId && employee.organizationId?.toString() !== organizationId.toString()) {
        throw new AppError('Access Denied: Employee does not belong to your organization', 403);
    }
    
    return employee;
};

/**
 * HR-specific profile update (Enforces Admin block).
 */
exports.updateEmployee = async (employeeId, payload, organizationId) => {
    const employee = await User.findById(employeeId);
    if (!employee) throw new AppError('Employee not found', 404);
    if (organizationId && employee.organizationId?.toString() !== organizationId.toString()) {
        throw new AppError('Access Denied: Employee does not belong to your organization', 403);
    }

    // Security Check
    if (payload.role && payload.role.toLowerCase() === 'admin') {
        throw new AppError('Security Violation: HR cannot promote a user to Admin', 403);
    }

    // Strip password from this route (should go through a dedicated password reset flow)
    delete payload.password;

    // Apply safe updates (we map them directly or use Object.assign for top-level fields)
    Object.assign(employee, payload);

    await employee.save();
    return employee;
};

/**
 * Smart toggle for activating/deactivating an employee.
 */
exports.toggleEmployeeStatus = async (employeeId, setActive, organizationId) => {
    const employee = await User.findById(employeeId);
    if (!employee) throw new AppError('Employee not found', 404);
    if (organizationId && employee.organizationId?.toString() !== organizationId.toString()) {
        throw new AppError('Access Denied: Employee does not belong to your organization', 403);
    }

    employee.isActive = setActive;
    await employee.save();

    return employee;
};

/**
 * Fetches active employees by team/department.
 */
exports.getEmployeesByTeam = async (team, organizationId) => {
    const query = {
        'profile.employment.department': team,
        isActive: true,
        role: { $ne: 'superadmin' }
    };
    if (organizationId) {
        query.organizationId = organizationId;
    }
    return await User.find(query)
    .select('-password')
    .sort({ name: 1 })
    .lean();
};