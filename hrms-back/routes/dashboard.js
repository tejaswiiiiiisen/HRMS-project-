const express = require('express');
const router = express.Router();
const dashboardController = require('../controllers/dashboard');
const attendanceController = require('../controllers/attendance');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// System Stats (Admin, HR, Manager only)
router.get('/stats', authorize('Admin', 'HR', 'Manager'), dashboardController.getSystemStats);

// Attendance Dashboard Widgets (Accessible by all, data filtered by role in controller)
router.get('/attendance', attendanceController.getDashboardAttendance);

// Employee-specific dashboard stats (accessible by all authenticated users)
router.get('/employee-stats', dashboardController.getEmployeeStats);

module.exports = router;