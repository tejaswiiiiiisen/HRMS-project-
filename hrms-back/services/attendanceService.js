// hrms-back/services/attendanceService.js
const Attendance = require('../models/Attendance');
const User = require('../models/User');
const CompanySettings = require('../models/CompanySettings');
const AppError = require('../utils/AppError');

/**
 * Builds the dashboard widgets based on user role and timeframe.
 */
exports.getDashboardStats = async (user, timeframe) => {
    const role = user.role.toLowerCase();
    
    // Determine Date Range
    const startDate = new Date();
    startDate.setHours(0, 0, 0, 0);
    if (timeframe === 'week') {
        startDate.setDate(startDate.getDate() - 7);
    } else if (timeframe === 'month') {
        startDate.setMonth(startDate.getMonth() - 1);
    }

    const startDateString = startDate.toLocaleDateString('en-CA');

    // Build RBAC Match Filter
    const matchFilter = { dateString: { $gte: startDateString } };
    
    const orgIdStr = user.organizationId ? user.organizationId.toString() : '';
    let orgIdObj = null;
    if (orgIdStr) {
        try {
            orgIdObj = new (require('mongoose').Types.ObjectId)(orgIdStr);
        } catch (e) {}
    }
    const orgIdQuery = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : null;

    // Find all users in the same organization
    const orgUsers = await User.find({ organizationId: orgIdQuery, role: { $ne: 'superadmin' } }, '_id').lean();
    const orgUserIds = orgUsers.map(u => u._id);

    if (role === 'employee') {
        matchFilter.user = user.id;
    } else if (role === 'manager') {
        const teamUsers = await User.find({ organizationId: orgIdQuery, team: user.team }, '_id').lean();
        matchFilter.user = { $in: teamUsers.map(u => u._id) };
    } else {
        matchFilter.user = { $in: orgUserIds };
    }

    // Run Aggregations in parallel
    const [todaysAttendance, workingFormatStats, recentList] = await Promise.all([
        Attendance.countDocuments({
            ...(matchFilter.user && { user: matchFilter.user }),
            dateString: new Date().toLocaleDateString('en-CA'),
            status: { $in: ['Present', 'Half-Day'] }
        }),
        Attendance.aggregate([
            { $match: matchFilter },
            { $group: { _id: '$workFormat', count: { $sum: 1 } } }
        ]),
        Attendance.find({
            ...(matchFilter.user && { user: matchFilter.user }),
            status: { $in: ['Present', 'Half-Day'] }
        })
        .populate('user', 'name')
        .sort({ checkInTime: -1 })
        .limit(5)
        .lean()
    ]);

    const Leave = require('../models/Leave');
    
    // Find all attendance records in the range
    const attendanceLogsInRange = await Attendance.find(matchFilter).lean();

    // Find all approved leaves that overlap with the range
    const leaveQuery = {
        status: 'Approved',
        startDate: { $lte: new Date() }, // Leaves starting on or before today
        endDate: { $gte: startDate }     // Leaves ending on or after startDate
    };
    const userQuery = matchFilter.user;
    if (userQuery) {
        leaveQuery.user = userQuery;
    } else {
        leaveQuery.user = { $in: orgUserIds };
    }
    const approvedLeavesInRange = await Leave.find(leaveQuery).lean();

    // Fetch user details to get active users count (taking joiningDate into account if available)
    const activeUsersQuery = {};
    if (role === 'employee') {
        activeUsersQuery._id = user.id;
    } else if (role === 'manager') {
        const teamUsers = await User.find({ organizationId: user.organizationId, team: user.team }, '_id').lean();
        activeUsersQuery._id = { $in: teamUsers.map(u => u._id) };
    } else {
        activeUsersQuery._id = { $in: orgUserIds };
    }
    const activeUsersInRange = await User.find({
        ...activeUsersQuery,
        organizationId: user.organizationId,
        $or: [
            { isActive: true },
            { status: 'Active' }
        ]
    }).select('_id profile.employment.joiningDate').lean();

    // Generate dates list from startDateString to today (inclusive)
    const dates = [];
    const iter = new Date(startDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    while (iter <= today) {
        dates.push(iter.toLocaleDateString('en-CA'));
        iter.setDate(iter.getDate() + 1);
    }

    const dailyOverview = dates.map(dateStr => {
        const dateLogs = attendanceLogsInRange.filter(log => log.dateString === dateStr);
        const present = dateLogs.filter(log => ['Present', 'Half-Day', 'Late'].includes(log.status)).length;
        
        // Count users who are active and joined before or on dateStr
        const activeUsersCount = activeUsersInRange.filter(u => {
            const rawJoinDate = u.profile?.employment?.joiningDate;
            if (!rawJoinDate) return true;
            const joinDate = new Date(rawJoinDate);
            if (isNaN(joinDate.getTime())) return true;
            const joinDateStr = joinDate.toLocaleDateString('en-CA');
            return joinDateStr <= dateStr;
        }).length;

        // Count users on leave on this date
        const targetDate = new Date(dateStr);
        targetDate.setHours(0, 0, 0, 0);
        const leaveUsersCount = approvedLeavesInRange.filter(l => {
            const sDate = new Date(l.startDate);
            sDate.setHours(0, 0, 0, 0);
            const eDate = new Date(l.endDate);
            eDate.setHours(0, 0, 0, 0);
            return sDate <= targetDate && eDate >= targetDate;
        }).length;

        const absent = Math.max(0, activeUsersCount - present - leaveUsersCount);

        return {
            _id: dateStr,
            present,
            absent
        };
    });

    // Format the working format output
    const workingFormat = workingFormatStats.reduce((acc, item) => {
        acc[item._id || 'Unspecified'] = item.count;
        return acc;
    }, {});

    return { todayPresent: todaysAttendance, workingFormat, overviewChart: dailyOverview, recentList };
};

/**
 * Shared logic to calculate stats for a specific user for the current month.
 * This fixes the duplicated code between 'Me' and 'EmployeeById' routes.
 */
exports.getMonthlyStatsForUser = async (userId) => {
    const startDate = new Date();
    startDate.setDate(1); 
    startDate.setHours(0, 0, 0, 0);
    const startDateString = startDate.toLocaleDateString('en-CA');

    const logs = await Attendance.find({
        user: userId,
        dateString: { $gte: startDateString }
    }).sort({ dateString: -1 }).lean();

    let present = 0, absent = 0, late = 0, onLeave = 0;  
    
    logs.forEach(log => {
        if (log.status === 'Present') present++;
        if (log.status === 'Absent') absent++;
        if (log.status === 'Late') { late++; present++; } 
        if (log.status === 'On Leave') onLeave++;
    });

    return {
        stats: { present, absent, onLeave, lateCheckIns: late },
        logs
    };
};

const isBeforeJoiningDate = (user, dateStr) => {
    const rawJoinDate = user?.profile?.employment?.joiningDate;
    if (!rawJoinDate) return false;
    const joinDate = new Date(rawJoinDate);
    if (isNaN(joinDate.getTime())) return false;
    const jYear = joinDate.getFullYear();
    const jMonth = String(joinDate.getMonth() + 1).padStart(2, '0');
    const jDay = String(joinDate.getDate()).padStart(2, '0');
    const joinDateStr = `${jYear}-${jMonth}-${jDay}`;
    return dateStr < joinDateStr;
};

/**
 * Fetches logs for the entire company on a specific date.
 */
exports.getLogsByDate = async (dateString, organizationId) => {
    // Resolve dateString timezone-agnostically to YYYY-MM-DD
    let targetDateString = dateString;
    if (!targetDateString) {
        targetDateString = new Date().toLocaleDateString('en-CA');
    }

    const orgIdStr = organizationId ? organizationId.toString() : '';
    let orgIdObj = null;
    if (orgIdStr) {
        try {
            orgIdObj = new (require('mongoose').Types.ObjectId)(orgIdStr);
        } catch (e) {}
    }
    const orgIdQuery = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : null;

    const activeUsers = await User.find({ 
        organizationId: orgIdQuery, 
        $or: [
            { isActive: true },
            { status: 'Active' }
        ] 
    })
        .select('name employeeId profile.employment')
        .lean();

    const userIds = activeUsers.map(u => u._id);
    const attendanceLogs = await Attendance.find({
        dateString: targetDateString,
        user: { $in: userIds }
    })
    .populate('user', 'name employeeId profile.employment')
    .lean(); 

    // Query approved leaves overlapping with targetDateString
    const Leave = require('../models/Leave');
    const targetDate = new Date(targetDateString);
    targetDate.setHours(0, 0, 0, 0);

    const leaves = await Leave.find({
        user: { $in: userIds },
        status: 'Approved',
        startDate: { $lte: targetDate },
        endDate: { $gte: targetDate }
    }).lean();

    const leavesMap = new Map(leaves.map(l => [l.user.toString(), l]));

    const logsMap = new Map(attendanceLogs.map(log => {
        const userId = log.user?._id?.toString() || log.user?.toString();
        return [userId, log];
    }));

    const allUsersMap = new Map(activeUsers.map(u => [u._id.toString(), u]));
    attendanceLogs.forEach(log => {
        if (log.user && log.user._id && !allUsersMap.has(log.user._id.toString())) {
            allUsersMap.set(log.user._id.toString(), log.user);
        }
    });

    const allUsers = Array.from(allUsersMap.values());

    return allUsers.map(user => {
        const existingLog = logsMap.get(user._id.toString());
        const beforeJoining = isBeforeJoiningDate(user, targetDateString);

        if (existingLog) {
            if (beforeJoining) {
                return {
                    ...existingLog,
                    status: null
                };
            }
            return existingLog;
        } else {
            const hasLeave = leavesMap.get(user._id.toString());
            return {
                _id: `virtual-${user._id}-${targetDateString}`,
                user,
                dateString: targetDateString,
                status: beforeJoining ? null : (hasLeave ? 'On Leave' : 'Absent'),
                workFormat: 'Office',
                checkInTime: null,
                checkOutTime: null,
                totalWorkedMinutes: 0,
                isLate: false,
                lateByMinutes: 0
            };
        }
    });
};

/**
 * Handles the Clock-In logic, including strict duplicate prevention and tardiness calculation.
 */
exports.clockIn = async (userId, ipAddress, workFormat = 'Office') => {
    const now = new Date();
    // Normalize to YYYY-MM-DD based on the server's local time
    const dateString = now.toLocaleDateString('en-CA'); // Outputs strict YYYY-MM-DD

    // 1. Database-Level Protection: Prevent double clock-ins
    const existingRecord = await Attendance.findOne({ user: userId, dateString });
    if (existingRecord) {
        // Because we use asyncHandler in the controller, throwing an AppError here is perfectly safe!
        throw new AppError('You have already clocked in today.', 400); 
    }

    // 2. Fetch Company Settings to determine tardiness rules
    const user = await User.findById(userId).select('organizationId').lean();
    const settings = await CompanySettings.findOne(user?.organizationId ? { organizationId: user.organizationId } : { organizationId: null });
    const workDayStart = settings?.attendance?.workDayStart || '09:00';
    const gracePeriod = settings?.attendance?.lateGracePeriodMinutes || 15;

    // 3. Calculate Tardiness Math
    const [startHour, startMinute] = workDayStart.split(':').map(Number);
    const expectedStartTime = new Date(now);
    expectedStartTime.setHours(startHour, startMinute, 0, 0);

    const lateThreshold = new Date(expectedStartTime.getTime() + (gracePeriod * 60000));
    const isLate = now > lateThreshold;
    
    let lateByMinutes = 0;
    if (isLate) {
        lateByMinutes = Math.floor((now - expectedStartTime) / 60000);
    }

    // 4. Create the formal record
    const newRecord = await Attendance.create({
        user: userId,
        dateString,
        date: now, // Kept for legacy queries or chronological sorting
        status: 'Present',
        workFormat,
        checkInTime: now,
        checkInIpAddress: ipAddress,
        isLate,
        lateByMinutes
    });

    return newRecord;
};

/**
 * Handles Clock-Out logic, mathematically calculating total time worked to feed the Payroll engine.
 */
exports.clockOut = async (userId) => {
    const now = new Date();
    const dateString = now.toLocaleDateString('en-CA');

    const record = await Attendance.findOne({ user: userId, dateString });

    if (!record) {
        throw new AppError('No active clock-in record found for today.', 404);
    }
    if (record.checkOutTime) {
        throw new AppError('You have already clocked out today.', 400);
    }

    // 1. Calculate time worked in minutes (to avoid floating point CPU bottlenecks later)
    const workedMinutes = Math.floor((now - record.checkInTime) / 60000);

    // 2. Update and save
    record.checkOutTime = now;
    record.totalWorkedMinutes = workedMinutes;
    
    await record.save();

    return record;
};

/**
 * Allows Admin or HR to manually mark or adjust an employee's attendance record.
 */
exports.markAttendance = async (requestingUser, data) => {
    // 1. Strict RBAC Gate
    if (!['admin', 'hr', 'superadmin'].includes(requestingUser.role.toLowerCase())) {
        throw new AppError('Access Denied: Only Admin, HR, or Super Admin can mark attendance.', 403);
    }

    const { employeeId, dateString, status, checkInTime, checkOutTime, workFormat = 'Office', notes } = data;

    if (!employeeId || !dateString || !status) {
        throw new AppError('employeeId, dateString, and status are required fields.', 400);
    }

    if (checkOutTime && checkOutTime !== '' && (!checkInTime || checkInTime === '')) {
        throw new AppError('Check-in time is required if check-out time is specified.', 400);
    }

    // 2. Verify target employee exists
    const user = await User.findById(employeeId);
    if (!user) {
        throw new AppError('Employee not found', 404);
    }

    // Prevent marking attendance before employee's joining date
    const rawJoinDate = user.profile?.employment?.joiningDate || user.createdAt;
    const joinDate = rawJoinDate ? new Date(rawJoinDate) : null;
    if (joinDate && !isNaN(joinDate.getTime())) {
        const jYear = joinDate.getFullYear();
        const jMonth = String(joinDate.getMonth() + 1).padStart(2, '0');
        const jDay = String(joinDate.getDate()).padStart(2, '0');
        const joinDateStr = `${jYear}-${jMonth}-${jDay}`;
        
        if (dateString < joinDateStr) {
            throw new AppError(`Cannot mark attendance for a date before the employee's joining date (${joinDateStr}).`, 400);
        }
    }

    // 3. Parse times
    let checkInDate = null;
    if (checkInTime) {
        if (checkInTime.includes('T') || checkInTime.includes('/')) {
            checkInDate = new Date(checkInTime);
        } else if (checkInTime.includes(':')) {
            const [h, m] = checkInTime.split(':').map(Number);
            checkInDate = new Date(dateString);
            checkInDate.setHours(h, m, 0, 0);
        }
    }

    let checkOutDate = null;
    if (checkOutTime) {
        if (checkOutTime.includes('T') || checkOutTime.includes('/')) {
            checkOutDate = new Date(checkOutTime);
        } else if (checkOutTime.includes(':')) {
            const [h, m] = checkOutTime.split(':').map(Number);
            checkOutDate = new Date(dateString);
            checkOutDate.setHours(h, m, 0, 0);
        }
    }

    // 4. Calculate Tardiness (isLate & lateByMinutes)
    let isLate = data.isLate;
    let lateByMinutes = data.lateByMinutes || 0;

    if (isLate === undefined) {
        // If not explicitly provided, calculate it based on shift check-in time rules
        if (['Present', 'Half-Day'].includes(status) && checkInDate) {
            const user = await User.findById(employeeId).select('organizationId').lean();
            const settings = await CompanySettings.findOne(user?.organizationId ? { organizationId: user.organizationId } : { organizationId: null });
            const workDayStart = settings?.attendance?.workDayStart || '09:00';
            const gracePeriod = settings?.attendance?.lateGracePeriodMinutes || 15;

            const [startHour, startMinute] = workDayStart.split(':').map(Number);
            const expectedStartTime = new Date(checkInDate);
            expectedStartTime.setHours(startHour, startMinute, 0, 0);

            const lateThreshold = new Date(expectedStartTime.getTime() + (gracePeriod * 60000));
            isLate = checkInDate > lateThreshold;
            if (isLate) {
                lateByMinutes = Math.floor((checkInDate - expectedStartTime) / 60000);
            } else {
                lateByMinutes = 0;
            }
        } else {
            isLate = false;
            lateByMinutes = 0;
        }
    }

    // 5. Calculate total worked minutes if checked in and checked out
    let totalWorkedMinutes = 0;
    if (checkInDate && checkOutDate) {
        if (checkOutDate < checkInDate) {
            throw new AppError('Check-out time cannot be before check-in time.', 400);
        }
        totalWorkedMinutes = Math.floor((checkOutDate - checkInDate) / 60000);
    }

    // 6. Upsert the attendance record
    const updateFields = {
        organizationId: user.organizationId || null,
        status,
        workFormat,
        checkInTime: checkInDate,
        checkOutTime: checkOutDate,
        isLate,
        lateByMinutes,
        totalWorkedMinutes,
        notes: notes || ''
    };

    const record = await Attendance.findOneAndUpdate(
        { user: employeeId, dateString },
        updateFields,
        { upsert: true, returnDocument: 'after', runValidators: true }
    );

    return record;
};

/**
 * Returns normalized calendar-based attendance view for a specific employee and month.
 */
exports.getMonthlyCalendarData = async (employeeId, month, year) => {
    const Leave = require('../models/Leave');
    const Holiday = require('../models/Holiday');

    const monthVal = parseInt(month, 10);
    const yearVal = parseInt(year, 10);

    const monthStr = String(monthVal).padStart(2, '0');
    const startOfMonthString = `${yearVal}-${monthStr}-01`;
    const lastDay = new Date(yearVal, monthVal, 0).getDate();
    const endOfMonthString = `${yearVal}-${monthStr}-${String(lastDay).padStart(2, '0')}`;

    // Fetch shift details from User model
    const employee = await User.findById(employeeId);
    const shiftName = employee?.profile?.employment?.shiftName || 'Day Shift';
    const shiftTiming = employee?.profile?.employment?.shiftTiming || '09:00 AM - 05:00 PM';

    // 1. Fetch Company Settings (for weekends)
    const settings = await CompanySettings.findOne().lean();
    const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    // 2. Fetch Attendance records in date range
    const attendanceRecords = await Attendance.find({
        user: employeeId,
        dateString: { $gte: startOfMonthString, $lte: endOfMonthString }
    }).lean();

    // Create a map of dateString -> attendance record
    const attendanceMap = new Map(attendanceRecords.map(r => [r.dateString, r]));

    // 3. Fetch Approved Leaves that overlap with this month
    const startOfMonthDate = new Date(`${startOfMonthString}T00:00:00.000Z`);
    const endOfMonthDate = new Date(`${endOfMonthString}T23:59:59.999Z`);
    
    const leaves = await Leave.find({
        user: employeeId,
        status: 'Approved',
        startDate: { $lte: endOfMonthDate },
        endDate: { $gte: startOfMonthDate }
    }).lean();

    // Helper to check if a specific dateString falls within any approved leave
    const getLeaveForDate = (dateStr) => {
        const dateObj = new Date(`${dateStr}T12:00:00.000Z`); // Noon to avoid timezone boundary shifts
        return leaves.find(l => {
            const start = new Date(l.startDate);
            start.setUTCHours(0, 0, 0, 0);
            const end = new Date(l.endDate);
            end.setUTCHours(23, 59, 59, 999);
            return dateObj >= start && dateObj <= end;
        });
    };

    // 4. Fetch Holidays in date range
    const holidays = await Holiday.find({
        dateString: { $gte: startOfMonthString, $lte: endOfMonthString }
    }).lean();
    
    const holidayMap = new Map(holidays.map(h => [h.dateString, h.name]));

    // 5. Generate days grid
    const today = new Date();
    const todayString = today.toLocaleDateString('en-CA'); // strict YYYY-MM-DD in server timezone

    const records = [];
    const daysOfWeek = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

    const formatTimeAMPM = (date) => {
        if (!date) return '--';
        const d = new Date(date);
        let hours = d.getHours();
        const minutes = String(d.getMinutes()).padStart(2, '0');
        const ampm = hours >= 12 ? 'PM' : 'AM';
        hours = hours % 12;
        hours = hours ? hours : 12; // the hour '0' should be '12'
        const hoursStr = String(hours).padStart(2, '0');
        return `${hoursStr}:${minutes} ${ampm}`;
    };

    const formatDuration = (totalMinutes) => {
        if (!totalMinutes) return '--';
        const hrs = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
        const mins = String(totalMinutes % 60).padStart(2, '0');
        return `${hrs}h ${mins}m`;
    };

    let summaryPresent = 0;
    let summaryAbsent = 0;
    let summaryLeave = 0;
    let summaryHalfDay = 0;
    let summaryHoliday = 0;
    let summaryWeekend = 0;

    for (let d = 1; d <= lastDay; d++) {
        const dateStr = `${yearVal}-${monthStr}-${String(d).padStart(2, '0')}`;
        const dateObj = new Date(yearVal, monthVal - 1, d);
        const dayName = daysOfWeek[dateObj.getDay()];

        const attendance = attendanceMap.get(dateStr);
        const isFuture = dateStr > todayString;

        let status = null;
        let checkIn = '--';
        let checkOut = '--';
        let isLate = false;
        let workFormat = 'Office';
        let notes = '';
        let totalWorkedMinutes = 0;
        let lateByMinutes = 0;

        const beforeJoining = isBeforeJoiningDate(employee, dateStr);

        if (beforeJoining) {
            status = null;
            notes = 'Not joined yet';
        } else if (attendance) {
            checkIn = formatTimeAMPM(attendance.checkInTime);
            checkOut = formatTimeAMPM(attendance.checkOutTime);
            isLate = attendance.isLate || false;
            workFormat = attendance.workFormat || 'Office';
            notes = attendance.notes || '';
            totalWorkedMinutes = attendance.totalWorkedMinutes || 0;
            lateByMinutes = attendance.lateByMinutes || 0;

            // Map database status
            if (attendance.status === 'Absent') {
                status = 'ABSENT';
            } else if (attendance.status === 'On Leave') {
                status = 'LEAVE';
            } else if (attendance.status === 'Half-Day' || attendance.status === 'Half Day') {
                status = 'HALF_DAY';
            } else {
                // Present status
                if (attendance.checkInTime && !attendance.checkOutTime && dateStr < todayString) {
                    status = 'MISSING_PUNCH';
                } else if (attendance.isLate) {
                    status = 'LATE';
                } else if (attendance.workFormat === 'Remote') {
                    status = 'WORK_FROM_HOME';
                } else {
                    status = 'PRESENT';
                }
            }
        } else if (!isFuture) {
            // Check other statuses for past/today
            const holidayName = holidayMap.get(dateStr);
            const leave = getLeaveForDate(dateStr);
            const isWeekend = !workingDays.includes(dayName);

            if (holidayName) {
                status = 'HOLIDAY';
                notes = holidayName;
            } else if (leave) {
                status = leave.isHalfDay ? 'HALF_DAY' : 'LEAVE';
                notes = `Approved leave: ${leave.leaveType} - ${leave.reason}`;
            } else if (isWeekend) {
                status = 'WEEKEND';
                notes = 'Weekend';
            } else {
                // Past days with no records are ABSENT
                // Today with no record remains null (not clocked in yet)
                if (dateStr < todayString) {
                    status = 'ABSENT';
                }
            }
        }

        // Increment summary counts for non-future days
        if (!isFuture && status) {
            if (['PRESENT', 'LATE', 'WORK_FROM_HOME'].includes(status)) summaryPresent++;
            else if (['ABSENT', 'MISSING_PUNCH'].includes(status)) summaryAbsent++;
            else if (status === 'LEAVE') summaryLeave++;
            else if (status === 'HALF_DAY') summaryHalfDay++;
            else if (status === 'HOLIDAY') summaryHoliday++;
            else if (status === 'WEEKEND') summaryWeekend++;
        }

        const overtimeMinutes = Math.max(0, totalWorkedMinutes - 480); // 8 hours is 480 minutes

        records.push({
            date: dateStr,
            status,
            checkIn,
            checkOut,
            duration: formatDuration(totalWorkedMinutes),
            totalWorkedMinutes,
            isLate,
            lateByMinutes,
            overtimeMinutes,
            overtime: formatDuration(overtimeMinutes),
            workFormat,
            notes,
            shift: `${shiftName} (${shiftTiming})`
        });
    }

    // Attendance Percentage Math
    const workingDaysCount = summaryPresent + summaryHalfDay + summaryAbsent;
    const presentCount = summaryPresent + summaryHalfDay * 0.5;
    const attendancePercentage = workingDaysCount > 0 
        ? Math.round((presentCount / workingDaysCount) * 100)
        : 100;

    const summary = {
        present: summaryPresent,
        absent: summaryAbsent,
        leave: summaryLeave,
        halfDay: summaryHalfDay,
        holiday: summaryHoliday,
        weekend: summaryWeekend,
        attendancePercentage
    };

    // Calculate smart insights
    let maxStreak = 0;
    let currentStreak = 0;
    let totalCheckInMinutes = 0;
    let checkInCount = 0;
    let lateArrivals = 0;
    let overtimeDays = 0;

    for (const r of records) {
        if (!r.status) continue;
        
        // Streak calculation
        if (['PRESENT', 'LATE', 'WORK_FROM_HOME'].includes(r.status)) {
            currentStreak++;
            if (currentStreak > maxStreak) {
                maxStreak = currentStreak;
            }
        } else if (!['WEEKEND', 'HOLIDAY', 'LEAVE'].includes(r.status)) {
            currentStreak = 0;
        }

        // Late arrivals
        if (r.status === 'LATE' || r.isLate) {
            lateArrivals++;
        }

        // Overtime days
        if (r.totalWorkedMinutes > 480) {
            overtimeDays++;
        }

        // Average Check-In calculation
        const attendance = attendanceMap.get(r.date);
        if (attendance && attendance.checkInTime) {
            const d = new Date(attendance.checkInTime);
            totalCheckInMinutes += d.getHours() * 60 + d.getMinutes();
            checkInCount++;
        }
    }

    const avgMin = checkInCount > 0 ? Math.round(totalCheckInMinutes / checkInCount) : 0;
    const avgHour = Math.floor(avgMin / 60);
    const avgMinutesVal = avgMin % 60;
    const avgAmPm = avgHour >= 12 ? 'PM' : 'AM';
    const displayHour = avgHour % 12 || 12;
    const averageCheckIn = checkInCount > 0 
        ? `${String(displayHour).padStart(2, '0')}:${String(avgMinutesVal).padStart(2, '0')} ${avgAmPm}`
        : '--:--';

    const insights = {
        perfectAttendanceStreak: maxStreak,
        averageCheckIn,
        lateArrivals,
        overtimeDays
    };

    return {
        month: monthVal,
        year: yearVal,
        summary,
        insights,
        records
    };
};

/**
 * Resets (deletes) all attendance records for today for the organization.
 */
exports.resetTodayAttendance = async (organizationId) => {
    const now = new Date();
    const dateString = now.toLocaleDateString('en-CA'); // YYYY-MM-DD
    
    let query = { dateString };
    if (organizationId) {
        // Find all users in the organization
        const orgUsers = await User.find({ organizationId }, '_id').lean();
        const orgUserIds = orgUsers.map(u => u._id);
        query.user = { $in: orgUserIds };
    }
    
    const result = await Attendance.deleteMany(query);
    return result;
};