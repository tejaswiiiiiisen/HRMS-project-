const mongoose = require('mongoose');
const Leave = require('../models/Leave');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const CompanySettings = require('../models/CompanySettings');
const Holiday = require('../models/Holiday');

/**
 * Calculates actual working days in range (excluding holidays and weekends)
 */
const getWorkingDaysInRange = async (start, end, isHalfDay, organizationId) => {
    // Fetch active holidays in range
    const holidays = await Holiday.find({
        date: { $gte: start, $lte: end },
        isDeleted: { $ne: true },
        status: 'Active'
    });
    
    const holidayDates = new Set(holidays.map(h => new Date(h.date).toISOString().split('T')[0]));
    
    // Fetch CompanySettings
    const settings = await CompanySettings.findOne(organizationId ? { organizationId } : { organizationId: null });
    const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    if (isHalfDay) {
        const startStr = start.toISOString().split('T')[0];
        const dayOfWeek = start.toLocaleDateString('en-US', { weekday: 'long' });
        if (workingDays.includes(dayOfWeek) && !holidayDates.has(startStr)) {
            return 0.5;
        }
        return 0;
    }

    let daysCount = 0;
    const current = new Date(start.getTime());
    while (current <= end) {
        const year = current.getFullYear();
        const month = String(current.getMonth() + 1).padStart(2, '0');
        const day = String(current.getDate()).padStart(2, '0');
        const dateStr = `${year}-${month}-${day}`;
        
        const dayOfWeek = current.toLocaleDateString('en-US', { weekday: 'long' });
        
        if (workingDays.includes(dayOfWeek) && !holidayDates.has(dateStr)) {
            daysCount++;
        }
        current.setDate(current.getDate() + 1);
    }
    return daysCount;
};


/**
 * Validates and creates a new leave request.
 */
exports.createLeaveRequest = async (userId, payload) => {
    const { leaveType, startDate, endDate, reason, numberOfDays, isHalfDay } = payload;

    // 1. Basic Validation
    if (!leaveType || !startDate || !endDate || !reason || !numberOfDays) {
        throw new AppError('Leave type, start date, end date, reason, and number of days are required', 400);
    }

    const start = new Date(startDate);
    const end = new Date(endDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    if (isNaN(start.getTime()) || isNaN(end.getTime())) {
        throw new AppError('Invalid date format', 400);
    }
    if (start < today) {
        throw new AppError('Start date cannot be in the past', 400);
    }
    if (end < start) {
        throw new AppError('End date must be after start date', 400);
    }

    // Fetch User to check quota and get organizationId
    const user = await User.findById(userId);
    if (!user) {
        throw new AppError('User not found', 404);
    }
    const organizationId = user.organizationId;

    // Calculate actual working days in range
    const workingDaysInRange = await getWorkingDaysInRange(start, end, isHalfDay, organizationId);

    let paidDays = 0;
    let unpaidDays = 0;

    if (leaveType === 'Unpaid') {
        paidDays = 0;
        unpaidDays = workingDaysInRange;
    } else {
        const settings = await CompanySettings.findOne(organizationId ? { organizationId } : { organizationId: null });
        const defaultQuota = settings?.leave?.defaultAnnualLeaveQuota;
        
        if (defaultQuota === undefined || defaultQuota === null) {
            throw new AppError('Your organization has not set the annual paid leave quota. Kindly ask your admin to do so.', 400);
        }

        const balance = user.profile?.financial?.paidLeaveBalance !== undefined && user.profile?.financial?.paidLeaveBalance !== null
            ? user.profile.financial.paidLeaveBalance 
            : defaultQuota;
        
        if (workingDaysInRange <= balance) {
            paidDays = workingDaysInRange;
            unpaidDays = 0;
        } else {
            paidDays = balance;
            unpaidDays = workingDaysInRange - balance;
        }
    }

    // 2. Database Validation: Prevent overlapping requests
    // UPGRADE: We strictly use 'user', not 'userId' to match the model schema
    const overlappingLeaves = await Leave.find({
        user: userId,
        status: { $in: ['Pending', 'Approved'] },
        $or: [
            { startDate: { $lte: end }, endDate: { $gte: start } }
        ]
    });

    if (overlappingLeaves.length > 0) {
        throw new AppError('You have an overlapping leave request that is pending or approved', 400);
    }

    // 3. Create Record
    const leave = await Leave.create({
        user: userId,
        leaveType,
        startDate: start,
        endDate: end,
        reason,
        numberOfDays,
        isHalfDay: isHalfDay || false,
        paidDays,
        unpaidDays,
        organizationId: organizationId || null
    });

    return await leave.populate('user', 'name email role');
};

/**
 * Fetches user's leave requests with optional filters.
 */
exports.getUserLeaves = async (userId, filters = {}) => {
    const { status, leaveType, year } = filters;
    const query = { user: userId };

    if (status) query.status = status;
    if (leaveType) query.leaveType = leaveType;
    
    if (year) {
        const startOfYear = new Date(year, 0, 1);
        const endOfYear = new Date(year, 11, 31, 23, 59, 59);
        query.startDate = { $gte: startOfYear, $lte: endOfYear };
    }

    return await Leave.find(query)
        .populate('user', 'name email role')
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 }) // Standard Mongoose timestamp field
        .lean();
};

/**
 * Fetches a single leave request.
 */
exports.getLeaveById = async (userId, leaveId) => {
    const leave = await Leave.findOne({ _id: leaveId, user: userId })
        .populate('user', 'name email role')
        .populate('reviewedBy', 'name email')
        .lean();

    if (!leave) throw new AppError('Leave request not found', 404);
    
    return leave;
};

/**
 * Cancels a pending leave request.
 */
exports.cancelLeave = async (userId, leaveId) => {
    const leave = await Leave.findOne({ _id: leaveId, user: userId });
    
    if (!leave) throw new AppError('Leave request not found', 404);
    if (leave.status !== 'Pending') {
        throw new AppError('Only pending leave requests can be cancelled', 400);
    }

    leave.status = 'Cancelled';
    await leave.save();

    return leave;
};

/**
 * Aggregates leave statistics for the current year.
 */
exports.getUserLeaveStats = async (userId) => {
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);

    const user = await User.findById(userId).select('profile.financial.paidLeaveBalance profile.financial.lwpBalance organizationId');
    const settings = await CompanySettings.findOne(user?.organizationId ? { organizationId: user.organizationId } : { organizationId: null });
    const defaultQuota = settings?.leave?.defaultAnnualLeaveQuota;
    const quotaNotSet = defaultQuota === undefined || defaultQuota === null;
    
    let paidLeaveBalance = null;
    let lwpBalance = 0;
    if (!quotaNotSet) {
        // Dynamically calculate actual remaining balance and LWP balance
        const approvedLeaves = await Leave.find({
            user: userId,
            status: 'Approved',
            startDate: { $gte: startOfYear, $lte: endOfYear }
        });
        const paidLeavesTaken = approvedLeaves.reduce((sum, l) => sum + (l.paidDays || 0), 0);
        paidLeaveBalance = Math.max(0, defaultQuota - paidLeavesTaken);

        const unpaidLeavesTaken = approvedLeaves.reduce((sum, l) => sum + (l.unpaidDays || 0), 0);
        lwpBalance = unpaidLeavesTaken;

        // Keep database in sync if it differs (self-healing)
        const updateFields = {};
        if (user?.profile?.financial?.paidLeaveBalance !== paidLeaveBalance) {
            updateFields['profile.financial.paidLeaveBalance'] = paidLeaveBalance;
        }
        if (user?.profile?.financial?.lwpBalance !== lwpBalance) {
            updateFields['profile.financial.lwpBalance'] = lwpBalance;
        }
        
        if (Object.keys(updateFields).length > 0) {
            await User.updateOne(
                { _id: userId },
                { $set: updateFields }
            );
        }
    }

    const matchStage = {
        $match: {
            user: new mongoose.Types.ObjectId(userId),
            startDate: { $gte: startOfYear, $lte: endOfYear }
        }
    };

    const [statsByStatus, statsByType] = await Promise.all([
        Leave.aggregate([
            matchStage,
            { $group: { _id: '$status', totalDays: { $sum: '$numberOfDays' }, count: { $sum: 1 } } }
        ]),
        Leave.aggregate([
            matchStage,
            { $group: { _id: '$leaveType', totalDays: { $sum: '$numberOfDays' }, count: { $sum: 1 } } }
        ])
    ]);

    return {
        year: currentYear,
        paidLeaveBalance,
        lwpBalance,
        quotaNotSet,
        byStatus: statsByStatus.reduce((acc, item) => ({ ...acc, [item._id]: { totalDays: item.totalDays, count: item.count } }), {}),
        byType: statsByType.reduce((acc, item) => ({ ...acc, [item._id]: { totalDays: item.totalDays, count: item.count } }), {})
    };
};

/**
 * Helper to get user IDs that the current approver is allowed to manage.
 * Admins can manage everyone. HR can only manage Employees and Managers.
 */
const getManageableUserIds = async (approverRole, organizationId) => {
    const filter = { isActive: true };
    if (organizationId) {
        filter.organizationId = organizationId;
    }
    const roleNormalized = approverRole ? approverRole.toLowerCase() : '';
    if (roleNormalized === 'hr') {
        filter.role = { $in: ['employee', 'manager'] };
    } else if (roleNormalized !== 'superadmin') {
        filter.role = { $ne: 'superadmin' };
    }
    const manageableUsers = await User.find(filter).select('_id');
    
    return manageableUsers.map(u => u._id);
};

/**
 * Fetches all leave requests for HR/Admin dashboards.
 */
exports.getAllTeamLeaves = async (filters, approverRole, organizationId) => {
    const { status, leaveType, targetUserId, currentUserId, startDate, endDate } = filters;
    const filterQuery = {};

    // 1. Enforce RBAC Scope
    const manageableIds = await getManageableUserIds(approverRole, organizationId);
    
    if (targetUserId) {
        // Self-access bypass: If the user is querying their own leaves, always allow it!
        const isSelf = currentUserId && targetUserId.toString() === currentUserId.toString();
        if (!isSelf) {
            // If HR tries to query an HR user directly, block them
            if (manageableIds && !manageableIds.some(id => id.toString() === targetUserId)) {
                throw new AppError('Unauthorized: You cannot manage this employee', 403);
            }
        }
        filterQuery.user = targetUserId;
    } else {
        filterQuery.user = { $in: manageableIds };
    }

    // 2. Apply Standard Filters
    if (status) filterQuery.status = status;
    if (leaveType) filterQuery.leaveType = leaveType;
    
    if (startDate || endDate) {
        filterQuery.startDate = {};
        if (startDate) filterQuery.startDate.$gte = new Date(startDate);
        if (endDate) filterQuery.startDate.$lte = new Date(endDate);
    }

    const leaves = await Leave.find(filterQuery)
        .populate('user', 'name email role profile.employment.department') // UPGRADE: Fixed to 'user'
        .populate('reviewedBy', 'name email')
        .sort({ createdAt: -1 })
        .lean();

    return leaves;
};

/**
 * Processes the Approval or Rejection workflow.
 */
exports.reviewLeaveRequest = async (leaveId, reviewerId, approverRole, action, rejectionReason = '', organizationId) => {
    const leave = await Leave.findById(leaveId).populate('user', 'name email role organizationId');
    
    if (!leave) throw new AppError('Leave request not found', 404);
    if (leave.status !== 'Pending') {
        throw new AppError(`Leave request is already ${leave.status.toLowerCase()}`, 400);
    }

    if (organizationId && (!leave.user || !leave.user.organizationId || leave.user.organizationId.toString() !== organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to review this leave request', 403);
    }

    // Enforce Superadmin Scope Restriction: Only Superadmin can manage a Superadmin's leave requests
    const leaveUserRole = leave.user && leave.user.role ? leave.user.role.toLowerCase() : 'employee';
    const roleNormalized = approverRole ? approverRole.toLowerCase() : '';
    if (leaveUserRole === 'superadmin' && roleNormalized !== 'superadmin') {
        throw new AppError('Access Denied: Only Superadmin can manage Superadmin leave requests', 403);
    }

    // Enforce HR Scope Restriction
    if (roleNormalized === 'hr' && ['hr', 'admin'].includes(leaveUserRole)) {
        throw new AppError('HR employees leave requests can only be managed by Admin', 403);
    }

    if (action === 'approve') {
        // Check overlaps
        const overlappingLeaves = await Leave.find({
            user: leave.user._id,
            _id: { $ne: leaveId },
            status: 'Approved',
            $or: [
                { startDate: { $lte: leave.endDate }, endDate: { $gte: leave.startDate } }
            ]
        });

        if (overlappingLeaves.length > 0) {
            throw new AppError('This leave overlaps with an already approved leave for this employee', 400);
        }
        
        leave.status = 'Approved';
        
        // Deduct paid leave balance
        const employee = await User.findById(leave.user._id);
        if (employee) {
            const settings = await CompanySettings.findOne(employee.organizationId ? { organizationId: employee.organizationId } : { organizationId: null });
            const defaultQuota = settings?.leave?.defaultAnnualLeaveQuota;
            const currentBalance = employee.profile?.financial?.paidLeaveBalance !== undefined && employee.profile?.financial?.paidLeaveBalance !== null
                ? employee.profile.financial.paidLeaveBalance 
                : (defaultQuota !== undefined && defaultQuota !== null ? defaultQuota : 0);
            const newBalance = Math.max(0, currentBalance - (leave.paidDays || 0));
            
            const currentLwp = employee.profile?.financial?.lwpBalance || 0;
            const newLwp = currentLwp + (leave.unpaidDays || 0);
            
            if (!employee.profile) employee.profile = {};
            if (!employee.profile.financial) employee.profile.financial = {};
            employee.profile.financial.paidLeaveBalance = newBalance;
            employee.profile.financial.lwpBalance = newLwp;
            employee.markModified('profile.financial');
            await employee.save();
        }
    } else if (action === 'reject') {
        if (!rejectionReason) throw new AppError('Rejection reason is mandatory', 400); // Enforcing models.json rule!
        leave.status = 'Rejected';
        leave.rejectionReason = rejectionReason;
    }

    leave.reviewedBy = reviewerId;
    leave.reviewedAt = new Date();
    await leave.save();

    return await leave.populate('reviewedBy', 'name email');
};

/**
 * Fetches dashboard statistics for HR/Admin
 */
exports.getTeamLeaveStats = async (filters, approverRole, organizationId) => {
    const currentYear = filters.year ? parseInt(filters.year) : new Date().getFullYear();
    const matchFilter = {
        startDate: { $gte: new Date(currentYear, 0, 1), $lte: new Date(currentYear, 11, 31, 23, 59, 59) }
    };

    const manageableIds = await getManageableUserIds(approverRole, organizationId);
    
    if (filters.team) {
        const teamFilter = {
            'profile.employment.department': filters.team, 
            isActive: true 
        };
        if (organizationId) {
            teamFilter.organizationId = organizationId;
        }
        const teamUsers = await User.find(teamFilter).select('_id');
        
        const teamIds = teamUsers.map(u => u._id);
        
        // Intersect team IDs with manageable IDs
        matchFilter.user = { $in: teamIds.filter(id => manageableIds.some(mId => mId.toString() === id.toString())) };
    } else {
        matchFilter.user = { $in: manageableIds };
    }

    const [stats, statsByType, pendingCount] = await Promise.all([
        Leave.aggregate([{ $match: matchFilter }, { $group: { _id: '$status', totalDays: { $sum: '$numberOfDays' }, count: { $sum: 1 } } }]),
        Leave.aggregate([{ $match: matchFilter }, { $group: { _id: '$leaveType', totalDays: { $sum: '$numberOfDays' }, count: { $sum: 1 } } }]),
        Leave.countDocuments({ ...matchFilter, status: 'Pending' })
    ]);

    return {
        year: currentYear,
        team: filters.team || 'All',
        pendingRequests: pendingCount,
        byStatus: stats.reduce((acc, item) => ({ ...acc, [item._id]: { totalDays: item.totalDays, count: item.count } }), {}),
        byType: statsByType.reduce((acc, item) => ({ ...acc, [item._id]: { totalDays: item.totalDays, count: item.count } }), {})
    };
};

/**
 * Fetches approved upcoming leaves for the dashboard widget.
 * Dynamically restricts scope based on whether the viewer is HR or Admin.
 */
exports.getUpcomingTeamLeaves = async (days = 30, limit = 50, approverRole, organizationId) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const futureDate = new Date();
    futureDate.setDate(futureDate.getDate() + parseInt(days));

    const filter = {
        status: 'Approved',
        startDate: { $gte: today, $lte: futureDate }
    };

    // Dynamically apply HR restrictions if applicable
    const manageableIds = await getManageableUserIds(approverRole, organizationId);
    filter.user = { $in: manageableIds };

    const leaves = await Leave.find(filter)
        .populate('user', 'name email role profile.employment.department')
        .sort({ startDate: 1 })
        .limit(parseInt(limit))
        .lean();

    return {
        count: leaves.length,
        period: `${days} days`,
        leaves
    };
};

/**
 * Deletes a pending leave request (HR/Admin only).
 */
exports.deleteLeave = async (leaveId, userRole, userId) => {
    const leave = await Leave.findById(leaveId);
    if (!leave) throw new AppError('Leave request not found', 404);

    if (leave.status !== 'Pending') {
        throw new AppError('Only pending leave requests can be deleted', 400);
    }

    const roleNormalized = userRole ? userRole.toLowerCase() : '';
    const isHrOrAdmin = ['admin', 'superadmin', 'hr'].includes(roleNormalized);
    if (!isHrOrAdmin) {
        throw new AppError('Unauthorized: Only HR or Admin can delete leave requests', 403);
    }

    await Leave.findByIdAndDelete(leaveId);
    return leave;
};