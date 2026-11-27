const express = require('express')
const router = express.Router()
const hrLeaveController = require('../controllers/hrLeave')
const { authenticate, authorize } = require('../middlewares/auth')

// All HR leave routes require authentication and HR/Admin role
router.use(authenticate)
router.use(authorize('HR', 'Admin'))

// HR leave management routes
router.get('/', hrLeaveController.getAllLeaveRequests)
router.get('/stats', hrLeaveController.getLeaveStatistics)
router.get('/upcoming', hrLeaveController.getUpcomingLeaves)
router.get('/employee/:userId', hrLeaveController.getLeaveRequestsByEmployee)
router.get('/:id', hrLeaveController.getLeaveRequestById)
router.patch('/:id/approve', hrLeaveController.approveLeaveRequest)
router.patch('/:id/reject', hrLeaveController.rejectLeaveRequest)

module.exports = router
