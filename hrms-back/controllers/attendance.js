const attendanceService = require('../services/attendanceService');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');

exports.getDashboardAttendance = asyncHandler(async (req, res, next) => {
    const { timeframe = 'week' } = req.query;
    
    // The service handles all the complex aggregation and RBAC math
    const dashboardData = await attendanceService.getDashboardStats(req.user, timeframe);
    
    res.status(200).json(dashboardData);
});

// Employee Self-Service Route (/api/attendance/me)
exports.getMyAttendance = asyncHandler(async (req, res, next) => {
    const userId = req.user.id; 
    
    const data = await attendanceService.getMonthlyStatsForUser(userId);
    
    res.status(200).json(data);
});

// RESTRICTED: Admin/HR/Manager or Self Route (/api/attendance/employee/:id)
exports.getEmployeeAttendanceLogs = asyncHandler(async (req, res, next) => {
    const userId = req.params.id;  
    
    if (!userId) {
        return next(new AppError('Employee ID is required', 400));
    }

    // Role-based + Owner-based authorization
    const role = req.user.role.toLowerCase();
    const isAuthorized = ['admin', 'hr', 'manager'].includes(role) || req.user.id.toString() === userId.toString();

    if (!isAuthorized) {
        return next(new AppError('Access Denied: You do not have permission to view this attendance history.', 403));
    }

    const Attendance = require('../models/Attendance');

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dateLimitString = thirtyDaysAgo.toLocaleDateString('en-CA'); // Outputs strict YYYY-MM-DD

    // Fetch the last 30 days of attendance records, sorted by date descending
    const logs = await Attendance.find({
        user: userId,
        dateString: { $gte: dateLimitString }
    }).sort({ dateString: -1 }).lean();

    let present = 0, absent = 0, late = 0, onLeave = 0;  
    logs.forEach(log => {
        if (log.status === 'Present') present++;
        if (log.status === 'Absent') absent++;
        if (log.status === 'Late') { late++; present++; } 
        if (log.status === 'On Leave') onLeave++;
    });

    res.status(200).json({
        success: true,
        stats: { present, absent, onLeave, lateCheckIns: late },
        logs,
        data: logs
    });
});

// RESTRICTED: Admin/HR Route (/api/attendance/daily)
exports.getTodaysAttendance = asyncHandler(async (req, res, next) => {
    const { date } = req.query;
    
    const logs = await attendanceService.getLogsByDate(date, req.user.organizationId);
    
    res.status(200).json(logs);
});

// POST: /api/attendance/clock-in
exports.clockIn = asyncHandler(async (req, res, next) => {
    const { workFormat } = req.body;
    
    // req.ip relies on Express trust proxy settings if behind a load balancer
    const record = await attendanceService.clockIn(req.user.id, req.ip, workFormat);
    
    res.status(201).json({ 
        success: true, 
        message: 'Clocked in successfully', 
        record 
    });
});

// PUT: /api/attendance/clock-out
exports.clockOut = asyncHandler(async (req, res, next) => {
    const record = await attendanceService.clockOut(req.user.id);
    
    res.status(200).json({ 
        success: true, 
        message: 'Clocked out successfully', 
        record 
    });
});

// POST: /api/attendance/mark
exports.markAttendance = asyncHandler(async (req, res, next) => {
    const record = await attendanceService.markAttendance(req.user, req.body);
    res.status(200).json({ 
        success: true, 
        message: 'Attendance record updated successfully', 
        record 
    });
});

// GET: /api/attendance/calendar
exports.getAttendanceCalendar = asyncHandler(async (req, res, next) => {
    const { employeeId = req.user.id, month, year } = req.query;

    if (!month || !year) {
        return next(new AppError('Month and year are required query parameters.', 400));
    }

    const User = require('../models/User');

    // Role-based + Owner-based authorization
    const role = req.user.role.toLowerCase();
    const isOwner = req.user.id.toString() === employeeId.toString();

    // Standard authorization: admin, hr, manager, superadmin
    let isAuthorized = ['admin', 'hr', 'superadmin'].includes(role) || isOwner;

    if (!isAuthorized && role === 'manager') {
        const targetUser = await User.findById(employeeId);
        if (targetUser && targetUser.team === req.user.team) {
            isAuthorized = true;
        }
    }

    if (!isAuthorized) {
        return next(new AppError('Access Denied: You do not have permission to view this attendance calendar.', 403));
    }

    const calendarData = await attendanceService.getMonthlyCalendarData(employeeId, month, year);

    res.status(200).json({
        success: true,
        ...calendarData
    });
});

// DELETE: /api/attendance/reset-today
exports.resetTodayAttendance = asyncHandler(async (req, res, next) => {
    const isAll = req.query.all === 'true' || req.query.scope === 'all';

    if (isAll) {
        // Only Admin or HR can reset attendance for all employees
        if (!['admin', 'hr'].includes(req.user.role.toLowerCase())) {
            return next(new AppError('Access Denied: Only Admin or HR can reset organization attendance.', 403));
        }

        await attendanceService.resetTodayAttendance(req.user.organizationId);

        return res.status(200).json({
            success: true,
            message: "Today's attendance records reset successfully for all employees."
        });
    } else {
        // Self-service reset for the logged-in user
        const Attendance = require('../models/Attendance');
        const dateString = new Date().toLocaleDateString('en-CA');
        
        await Attendance.deleteOne({
            user: req.user.id,
            dateString
        });

        return res.status(200).json({
            success: true,
            message: "Today's attendance reset successfully"
        });
    }
});