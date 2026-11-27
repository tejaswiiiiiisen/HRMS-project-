const adminService = require('../services/adminService');
const User = require('../models/User');
const Project = require('../models/Project');
const Leave = require('../models/Leave');
const Attendance = require('../models/Attendance');
const Holiday = require('../models/Holiday');
const asyncHandler = require('../utils/asyncHandler');

exports.getSystemStats = asyncHandler(async (req, res, next) => {
    // 1. Fetch base system stats (which contains totalUsers, activeUsers, inactiveUsers, etc.)
    const stats = await adminService.getSystemStats(req.user.role, req.user.team, req.user.organizationId);

    // 2. Execute dynamic Mongoose aggregation pipeline for role distribution
    const mongoose = require('mongoose');
    const matchFilter = {};
    if (req.user.organizationId) {
        const orgIdStr = req.user.organizationId.toString();
        let orgIdObj = null;
        try {
            orgIdObj = new mongoose.Types.ObjectId(orgIdStr);
        } catch (e) {}
        matchFilter.organizationId = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : orgIdStr;
    }
    if (!(req.user.role === 'admin' || req.user.role === 'hr' || req.user.role === 'superadmin')) {
        matchFilter['profile.employment.department'] = req.user.team;
    }
    
    // We match status: 'Active' or isActive: true to support either database schema version
    const roleCounts = await User.aggregate([
        { 
            $match: { 
                ...matchFilter,
                $or: [
                    { status: 'Active' },
                    { isActive: true }
                ]
            } 
        },
        { 
            $group: { 
                _id: "$role", 
                count: { $sum: 1 } 
            } 
        }
    ]);

    // 3. Map output array to [{ name: "Admin", value: 5 }, { name: "Developer", value: 12 }]
    const roleDistribution = roleCounts.map(item => {
        const rawName = item._id || 'Unassigned';
        // Capitalize role name (e.g. employee -> Employee, hr -> HR)
        let name = rawName.charAt(0).toUpperCase() + rawName.slice(1).toLowerCase();
        if (rawName.toLowerCase() === 'hr') {
            name = 'HR';
        }
        
        return {
            name,
            value: item.count
        };
    });

    // 4. Return combined stats with roleDistribution so it is completely backwards-compatible
    res.status(200).json({
        success: true,
        ...stats,
        roleDistribution
    });
});

// ─── Employee-Specific Dashboard Stats ───────────────────────────────────────
const DEFAULT_ANNUAL_LEAVE = 24;

exports.getEmployeeStats = asyncHandler(async (req, res, next) => {
    const userId = req.user.id;
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth(); // 0-indexed

    // ── 1. Assigned Projects ──
    // Count projects where this user is either a team member or the manager
    const assignedProjects = await Project.countDocuments({
        $or: [
            { teamMembers: userId },
            { manager: userId }
        ]
    });

    // ── 2. Leave Balance ──
    // Sum all approved leave days for the current year
    const yearStart = new Date(currentYear, 0, 1);
    const yearEnd = new Date(currentYear, 11, 31, 23, 59, 59);

    const leaveAgg = await Leave.aggregate([
        {
            $match: {
                user: req.user._id || new (require('mongoose').Types.ObjectId)(userId),
                status: 'Approved',
                startDate: { $gte: yearStart, $lte: yearEnd }
            }
        },
        {
            $group: {
                _id: null,
                totalDays: { $sum: '$numberOfDays' }
            }
        }
    ]);

    const approvedLeaveDays = leaveAgg.length > 0 ? leaveAgg[0].totalDays : 0;
    const leaveBalance = Math.max(0, DEFAULT_ANNUAL_LEAVE - approvedLeaveDays);

    // ── 3. Total Working Days (current month) ──
    // Calculate: calendar days elapsed so far, minus weekends, minus holidays
    const monthStart = new Date(currentYear, currentMonth, 1);
    const today = new Date(currentYear, currentMonth, now.getDate());

    // Count weekdays from month start to today (inclusive)
    let totalWorkingDays = 0;
    const iterDate = new Date(monthStart);
    while (iterDate <= today) {
        const dayOfWeek = iterDate.getDay();
        if (dayOfWeek !== 0 && dayOfWeek !== 6) { // Not Sunday or Saturday
            totalWorkingDays++;
        }
        iterDate.setDate(iterDate.getDate() + 1);
    }

    // Subtract holidays that fall on weekdays within this range
    const holidays = await Holiday.find({
        date: { $gte: monthStart, $lte: today },
        status: 'Active',
        isDeleted: { $ne: true }
    });

    const holidayCount = holidays.filter(h => {
        const hDay = new Date(h.date).getDay();
        return hDay !== 0 && hDay !== 6; // Only count holidays that fall on weekdays
    }).length;

    totalWorkingDays = Math.max(0, totalWorkingDays - holidayCount);

    // ── 4. Total Present Days (current month) ──
    const monthStartStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-01`;
    const todayStr = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    const presentAgg = await Attendance.aggregate([
        {
            $match: {
                user: req.user._id || new (require('mongoose').Types.ObjectId)(userId),
                dateString: { $gte: monthStartStr, $lte: todayStr },
                status: { $in: ['Present', 'Half-Day'] }
            }
        },
        {
            $group: {
                _id: null,
                count: {
                    $sum: {
                        $cond: [{ $eq: ['$status', 'Half-Day'] }, 0.5, 1]
                    }
                }
            }
        }
    ]);

    const totalPresentDays = presentAgg.length > 0 ? presentAgg[0].count : 0;

    res.status(200).json({
        success: true,
        data: {
            assignedProjects,
            leaveBalance,
            totalWorkingDays,
            totalPresentDays,
        }
    });
});
