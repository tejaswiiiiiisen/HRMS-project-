const express = require('express')
const router = express.Router()
const adminLeaveController = require('../controllers/adminLeave')
const { authenticate, authorize } = require('../middlewares/auth')

// All Admin leave routes require authentication and Admin role
router.use(authenticate)
router.use(authorize('Admin'))

// Admin leave management routes
router.get('/', adminLeaveController.getAllLeaveRequests)
router.get('/hr', adminLeaveController.getHRLeaveRequests)
router.get('/stats', adminLeaveController.getLeaveStatistics)
router.get('/upcoming', adminLeaveController.getUpcomingLeaves)
router.get('/employee/:userId', adminLeaveController.getLeaveRequestsByEmployee)
router.get('/:id', adminLeaveController.getLeaveRequestById)
router.patch('/:id/approve', adminLeaveController.approveLeaveRequest)
router.patch('/:id/reject', adminLeaveController.rejectLeaveRequest)

module.exports = router
