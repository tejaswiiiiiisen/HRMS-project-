const express = require('express');
const router = express.Router();
const attendanceController = require('../controllers/attendance');
const { authenticate, authorize } = require('../middlewares/auth');

// Require valid JWT for all routes in this file
router.use(authenticate);

// EMPLOYEE ROUTES (Self-Service)
// --- Write Operations (The new routes) ---
router.post('/clock-in', attendanceController.clockIn);
router.put('/clock-out', attendanceController.clockOut);
router.delete('/reset-today', attendanceController.resetTodayAttendance);

// --- Read Operations (Your existing routes) ---
router.get('/dashboard', authorize('admin', 'hr', 'manager'), attendanceController.getDashboardAttendance);
router.get('/me', attendanceController.getMyAttendance);
router.get('/calendar', attendanceController.getAttendanceCalendar);
router.get('/employee/:id', attendanceController.getEmployeeAttendanceLogs);
router.get('/daily', authorize('admin', 'hr'), attendanceController.getTodaysAttendance);
router.post('/mark', authorize('admin', 'hr'), attendanceController.markAttendance);

module.exports = router;