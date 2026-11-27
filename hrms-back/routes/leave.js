const express = require('express')
const router = express.Router()
const leaveController = require('../controllers/leave')
const { authenticate } = require('../middlewares/auth')

// All leave routes require authentication
router.use(authenticate)

// Employee leave routes
router.post('/', leaveController.createLeaveRequest)
router.get('/', leaveController.getMyLeaveRequests)
router.get('/stats', leaveController.getMyLeaveStats)
router.get('/stats/:userId', leaveController.getUserLeaveStats)
router.get('/:id', leaveController.getLeaveRequestById)
router.patch('/:id/cancel', leaveController.cancelLeaveRequest)
router.delete('/:id', leaveController.deleteLeaveRequest)

module.exports = router
