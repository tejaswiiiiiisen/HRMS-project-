const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const Applicant = require('../models/Applicant');
const JobOpening = require('../models/JobOpening');
const AppError = require('../utils/AppError');

/**
 * Super Admin user creation (No restrictions).
 */
exports.createUser = async (payload) => {
    const { name, email, password, role = 'employee', team, profile } = payload;

    if (!name || !email || !password) {
        throw new AppError('Name, email, and password are required', 400);
    }

    if (password.length < 6) {
        throw new AppError('Password must be at least 6 characters long', 400);
    }

    const emailRegex = /^\S+@\S+\.\S+$/;
    if (!emailRegex.test(email)) {
        throw new AppError('Please provide a valid email address', 400);
    }

    const existingUser = await User.findOne({ email: email.toLowerCase() }).lean();
    if (existingUser) {
        throw new AppError('User with this email already exists', 409);
    }

    const normalizedRole = role.toLowerCase();
    
    // Verify employee limit
    const { checkEmployeeLimit } = require('../utils/orgLimit');
    if (normalizedRole !== 'admin') {
        await checkEmployeeLimit(payload.organizationId);
    }

    // Create the user, mapping the team to the correct nested schema location
    const user = await User.create({
        name, 
        email: email.toLowerCase(), 
        password, 
        role: normalizedRole, 
        organizationId: payload.organizationId,
        'profile.employment.department': team, 
        profile
    });

    return user.toJSON();
};

/**
 * Hard delete a user and ALL associated security tokens.
 */
exports.deleteUser = async (targetId, requestingUserId) => {
    if (targetId.toString() === requestingUserId.toString()) {
        throw new AppError('Security Violation: Cannot delete your own Super Admin account', 403);
    }

    const user = await User.findById(targetId);
    if (!user) throw new AppError('User not found', 404);

    // FIX: Using the correct 'user' reference per the models.json blueprint
    await Promise.all([
        User.findByIdAndDelete(targetId),
        RefreshToken.deleteMany({ user: targetId }) 
    ]);

    return true;
};

/**
 * Super Admin password override. Instantly kills active sessions.
 */
exports.updateUserPassword = async (targetId, newPassword) => {
    if (!newPassword || newPassword.length < 6) {
        throw new AppError('Password must be at least 6 characters long', 400);
    }

    const user = await User.findById(targetId);
    if (!user) throw new AppError('User not found', 404);

    // Trigger the pre-save hook and the auth middleware invalidation
    user.password = newPassword;
    user.passwordChangedAt = new Date(); // CRITICAL FIX: Kills active 15-minute access tokens
    await user.save();

    // FIX: Correct 'user' reference
    await RefreshToken.deleteMany({ user: targetId }); 

    return true;
};

/**
 * Generates the Dashboard Statistics scoped to organization.
 */
exports.getSystemStats = async (role, team, organizationId) => {
    const mongoose = require('mongoose');
    const matchFilter = {};
    if (organizationId) {
        const orgIdStr = organizationId.toString();
        let orgIdObj = null;
        try {
            orgIdObj = new mongoose.Types.ObjectId(orgIdStr);
        } catch (e) {}
        matchFilter.organizationId = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : orgIdStr;
    }
    if (!(role === 'admin' || role === 'hr' || role === 'superadmin')) {
        matchFilter['profile.employment.department'] = team;
    }
    if (role !== 'superadmin') {
        matchFilter.role = { $ne: 'superadmin' };
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const userIds = await User.find(matchFilter).distinct('_id');
    const Leave = require('../models/Leave');

    const [
        totalUsers, activeUsers, inactiveUsers, newUsers,
        usersByRole, usersByTeam, recentUsers, roleDistribution,
        pendingLeaves, totalApplicants, openPositions
    ] = await Promise.all([
        User.countDocuments(matchFilter),
        User.countDocuments({ ...matchFilter, isActive: true }),
        User.countDocuments({ ...matchFilter, isActive: false }),
        User.countDocuments({ ...matchFilter, createdAt: { $gte: thirtyDaysAgo } }),
        User.aggregate([
            { $match: matchFilter },
            { $group: { _id: '$role', count: { $sum: 1 } } }
        ]),
        // FIX: Aggregating by the correct nested schema field
        User.aggregate([
            { $match: { ...matchFilter, 'profile.employment.department': { $exists: true, $ne: null } } },
            { $group: { _id: '$profile.employment.department', count: { $sum: 1 } } }
        ]),
        User.find({
            ...matchFilter,
            $or: [
                { 'profile.employment.joiningDate': { $gte: thirtyDaysAgo } },
                { 
                    'profile.employment.joiningDate': { $exists: false }, 
                    createdAt: { $gte: thirtyDaysAgo } 
                },
                { 
                    'profile.employment.joiningDate': null, 
                    createdAt: { $gte: thirtyDaysAgo } 
                }
            ]
        })
            .sort({ createdAt: -1 })
            .limit(5)
            .select('name profile role email isActive createdAt employeeId')
            .lean(),
        User.aggregate([
            { $match: { ...matchFilter, isActive: true } },
            { $group: { _id: "$role", value: { $sum: 1 } } },
            { $project: { name: "$_id", value: 1, _id: 0 } }
        ]),
        Leave.find({
            user: { $in: userIds },
            status: 'Pending'
        })
        .populate('user', 'name profile')
        .sort({ createdAt: -1 })
        .limit(5)
        .lean(),
        Applicant.countDocuments({ organizationId: matchFilter.organizationId }),
        JobOpening.countDocuments({ organizationId: matchFilter.organizationId, status: 'Active' })
    ]);

    const formattedRecentEmployees = recentUsers.map(user => ({
        _id: user._id,
        name: user.name,
        employeeId: user.employeeId,
        avatar: user.profile?.avatar || '',
        jobTitle: user.profile?.employment?.designation || user.role || 'Unspecified',
        netSalary: user?.profile?.financial?.salary || 0,
        status: user.isActive ? 'ACTIVE' : 'PENDING',
        joiningDate: user.profile?.employment?.joiningDate || user.createdAt
    }));

    const formattedPendingLeaves = pendingLeaves.map(leave => ({
        _id: leave._id,
        employeeName: leave.user?.name || 'Unknown',
        avatar: leave.user?.profile?.avatar || '',
        leaveType: leave.leaveType,
        numberOfDays: leave.numberOfDays,
        createdAt: leave.createdAt
    }));

    return {
        totalUsers, activeUsers, inactiveUsers, newUsers,
        usersByRole: usersByRole.reduce((acc, item) => ({ ...acc, [item._id || 'Unassigned']: item.count }), {}),
        usersByTeam: usersByTeam.reduce((acc, item) => ({ ...acc, [item._id]: item.count }), {}),
        recentEmployees: formattedRecentEmployees,
        pendingLeaves: formattedPendingLeaves,
        roleDistribution,
        totalApplicants,
        openPositions
    };
};

/**
 * Super Admin user update.
 */
exports.updateUser = async (targetId, payload) => {
    const user = await User.findById(targetId);
    if (!user) throw new AppError('User not found', 404);

    // Prevent modifying sensitive or password fields directly through this endpoint
    delete payload.password;
    delete payload.organizationId; // Enforce tenant isolation

    // Construct flat update query for Mongoose nested object mapping
    const updateObj = {};
    const flatten = (obj, prefix = '') => {
        if (!obj) return;
        Object.keys(obj).forEach(key => {
            const val = obj[key];
            const newKey = prefix ? `${prefix}.${key}` : key;
            if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
                flatten(val, newKey);
            } else {
                updateObj[newKey] = val;
            }
        });
    };
    flatten(payload);

    const updatedUser = await User.findByIdAndUpdate(
        targetId,
        { $set: updateObj },
        { returnDocument: 'after', runValidators: true }
    );

    return updatedUser.toJSON();
};