const mongoose = require('mongoose')
const Leave = require('../models/Leave')
const User = require('../models/User')
const leaveService = require('../services/leaveService');
const asyncHandler = require('../utils/asyncHandler');

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id)

/**
 * @swagger
 * /admin/leaves:
 *   get:
 *     summary: Get all leave requests (Admin) - Can see all including HR employees
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Approved, Rejected, Cancelled]
 *         description: Filter by status
 *       - in: query
 *         name: leaveType
 *         schema:
 *           type: string
 *           enum: [Sick, Vacation, Personal, Emergency, Other]
 *         description: Filter by leave type
 *       - in: query
 *         name: userId
 *         schema:
 *           type: string
 *         description: Filter by user ID
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [Employee, Manager, HR, Admin]
 *         description: Filter by employee role
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter by start date (from)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter by start date (to)
 *     responses:
 *       200:
 *         description: Leave requests retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                 leaves:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Leave'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getAllLeaveRequests = asyncHandler(async (req, res, next) => {
    // We pass req.query (which contains pagination, status, etc.) and the admin role!
    const leaves = await leaveService.getAllTeamLeaves(req.query, req.user.role, req.user.organizationId);
    
    res.status(200).json({ 
        success: true, 
        count: leaves.length, 
        leaves 
    });
});

/**
 * @swagger
 * /admin/leaves/hr:
 *   get:
 *     summary: Get HR employees' leave requests (Admin)
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Approved, Rejected, Cancelled]
 *         description: Filter by status
 *       - in: query
 *         name: leaveType
 *         schema:
 *           type: string
 *           enum: [Sick, Vacation, Personal, Emergency, Other]
 *         description: Filter by leave type
 *       - in: query
 *         name: startDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter by start date (from)
 *       - in: query
 *         name: endDate
 *         schema:
 *           type: string
 *           format: date
 *         description: Filter by start date (to)
 *     responses:
 *       200:
 *         description: HR leave requests retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                 leaves:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Leave'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getHRLeaveRequests = asyncHandler(async (req, res, next) => {
    // Admin checking specifically on HR's leaves
    const filters = { ...req.query, role: 'hr' };
    const leaves = await leaveService.getAllTeamLeaves(filters, req.user.role, req.user.organizationId);
    
    res.status(200).json({ success: true, count: leaves.length, leaves });
});

/**
 * @swagger
 * /admin/leaves/{id}:
 *   get:
 *     summary: Get leave request by ID (Admin)
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Leave request ID
 *     responses:
 *       200:
 *         description: Leave request retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Leave'
 *       404:
 *         description: Leave request not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getLeaveRequestById = asyncHandler(async (req, res, next) => {
    const leaves = await leaveService.getAllTeamLeaves({ targetUserId: req.params.id }, req.user.role, req.user.organizationId);
    res.status(200).json({ success: true, leave: leaves[0] });
});

/**
 * @swagger
 * /admin/leaves/{id}/approve:
 *   patch:
 *     summary: Approve leave request (Admin) - Can approve any leave including HR employees
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Leave request ID
 *     responses:
 *       200:
 *         description: Leave request approved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 leave:
 *                   $ref: '#/components/schemas/Leave'
 *       400:
 *         description: Bad request - leave already processed or overlaps with existing leave
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Leave request not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.approveLeaveRequest = asyncHandler(async (req, res, next) => {
    const leave = await leaveService.reviewLeaveRequest(req.params.id, req.user.id, req.user.role, 'approve', undefined, req.user.organizationId);
    
    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        userId: leave.userId,
        orgId: req.user.organizationId,
        title: 'Leave Approved',
        message: `Your leave request for ${leave.leaveType} (${new Date(leave.startDate).toLocaleDateString()} to ${new Date(leave.endDate).toLocaleDateString()}) has been approved.`,
        type: 'Leave',
        link: '/leaves'
    });

    res.status(200).json({ success: true, message: 'Leave request approved successfully', leave });
});

/**
 * @swagger
 * /admin/leaves/{id}/reject:
 *   patch:
 *     summary: Reject leave request (Admin) - Can reject any leave including HR employees
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Leave request ID
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               rejectionReason:
 *                 type: string
 *                 description: Reason for rejection
 *     responses:
 *       200:
 *         description: Leave request rejected successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 leave:
 *                   $ref: '#/components/schemas/Leave'
 *       400:
 *         description: Bad request - leave already processed
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Leave request not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.rejectLeaveRequest = asyncHandler(async (req, res, next) => {
    const rejectionReason = req.body ? req.body.rejectionReason : undefined;
    const leave = await leaveService.reviewLeaveRequest(req.params.id, req.user.id, req.user.role, 'reject', rejectionReason, req.user.organizationId);

    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        userId: leave.userId,
        orgId: req.user.organizationId,
        title: 'Leave Rejected',
        message: `Your leave request for ${leave.leaveType} has been rejected.${rejectionReason ? ` Reason: ${rejectionReason}` : ''}`,
        type: 'Leave',
        link: '/leaves'
    });

    res.status(200).json({ success: true, message: 'Leave request rejected successfully', leave });
});

/**
 * @swagger
 * /admin/leaves/employee/{userId}:
 *   get:
 *     summary: Get leave requests by employee (Admin)
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: userId
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *       - in: query
 *         name: status
 *         schema:
 *           type: string
 *           enum: [Pending, Approved, Rejected, Cancelled]
 *         description: Filter by status
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: Filter by year
 *     responses:
 *       200:
 *         description: Leave requests retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 employee:
 *                   type: object
 *                   properties:
 *                     id:
 *                       type: string
 *                     name:
 *                       type: string
 *                     email:
 *                       type: string
 *                     role:
 *                       type: string
 *                     team:
 *                       type: string
 *                 count:
 *                   type: integer
 *                 leaves:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Leave'
 *       404:
 *         description: Employee not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getLeaveRequestsByEmployee = asyncHandler(async (req, res, next) => {
    const filters = { ...req.query, targetUserId: req.params.userId };
    const leaves = await leaveService.getAllTeamLeaves(filters, req.user.role, req.user.organizationId);
    
    res.status(200).json({ success: true, count: leaves.length, leaves });
});
/**
 * @swagger
 * /admin/leaves/stats:
 *   get:
 *     summary: Get leave statistics (Admin) - Can see all statistics
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: year
 *         schema:
 *           type: integer
 *         description: Filter by year
 *       - in: query
 *         name: team
 *         schema:
 *           type: string
 *         description: Filter by team
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [Employee, Manager, HR, Admin]
 *         description: Filter by role
 *     responses:
 *       200:
 *         description: Leave statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 year:
 *                   type: integer
 *                 team:
 *                   type: string
 *                 role:
 *                   type: string
 *                 pendingRequests:
 *                   type: integer
 *                 byStatus:
 *                   type: object
 *                   additionalProperties:
 *                     type: object
 *                     properties:
 *                       totalDays:
 *                         type: number
 *                       count:
 *                         type: integer
 *                 byType:
 *                   type: object
 *                   additionalProperties:
 *                     type: object
 *                     properties:
 *                       totalDays:
 *                         type: number
 *                       count:
 *                         type: integer
 *                 byRole:
 *                   type: object
 *                   additionalProperties:
 *                     type: object
 *                     properties:
 *                       totalDays:
 *                         type: number
 *                       count:
 *                         type: integer
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getLeaveStatistics = asyncHandler(async (req, res, next) => {
    const stats = await leaveService.getTeamLeaveStats(req.query, req.user.role, req.user.organizationId);
    res.status(200).json({ success: true, data: stats });
});

/**
 * @swagger
 * /admin/leaves/upcoming:
 *   get:
 *     summary: Get upcoming leaves (Admin) - Can see all upcoming leaves
 *     tags: [Admin Leave]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: days
 *         schema:
 *           type: integer
 *           default: 30
 *         description: Number of days to look ahead
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [Employee, Manager, HR, Admin]
 *         description: Filter by role
 *     responses:
 *       200:
 *         description: Upcoming leaves retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                 period:
 *                   type: string
 *                 role:
 *                   type: string
 *                 leaves:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/Leave'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getUpcomingLeaves = asyncHandler(async (req, res, next) => {
    const { days, limit } = req.query;
    const data = await leaveService.getUpcomingTeamLeaves(days, limit, req.user.role, req.user.organizationId);
    
    res.status(200).json({ success: true, ...data });
});