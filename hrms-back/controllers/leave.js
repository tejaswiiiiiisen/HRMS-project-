const leaveService = require('../services/leaveService');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @swagger
 * /leaves:
 *   post:
 *     summary: Create a leave request (Employee)
 *     tags: [Leave]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LeaveRequest'
 *     responses:
 *       201:
 *         description: Leave request created successfully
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
 *         description: Bad request - validation error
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
exports.createLeaveRequest = asyncHandler(async (req, res, next) => {
    const leave = await leaveService.createLeaveRequest(req.user.id, req.body);
    
    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        orgId: req.user.organizationId,
        title: 'New Leave Request',
        message: `${req.user.name || 'An employee'} has requested ${leave.leaveType} leave from ${new Date(leave.startDate).toLocaleDateString()} to ${new Date(leave.endDate).toLocaleDateString()}.`,
        type: 'Leave',
        link: '/admin/leaves'
    });

    res.status(201).json({
        success: true,
        message: 'Leave request created successfully',
        leave
    });
});

/**
 * @swagger
 * /leaves:
 *   get:
 *     summary: Get own leave requests (Employee)
 *     tags: [Leave]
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
exports.getMyLeaveRequests = asyncHandler(async (req, res, next) => {
    const leaves = await leaveService.getUserLeaves(req.user.id, req.query);
    
    res.status(200).json({
        success: true,
        count: leaves.length,
        leaves
    });
});

/**
 * @swagger
 * /leaves/{id}:
 *   get:
 *     summary: Get leave request by ID (Employee - own requests only)
 *     tags: [Leave]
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
    const leave = await leaveService.getLeaveById(req.user.id, req.params.id);
    
    res.status(200).json({
        success: true,
        leave
    });
});

/**
 * @swagger
 * /leaves/{id}/cancel:
 *   patch:
 *     summary: Cancel own leave request (Employee - only pending requests)
 *     tags: [Leave]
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
 *         description: Leave request cancelled successfully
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
 *         description: Bad request - only pending requests can be cancelled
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
exports.cancelLeaveRequest = asyncHandler(async (req, res, next) => {
    const leave = await leaveService.cancelLeave(req.user.id, req.params.id);
    
    res.status(200).json({
        success: true,
        message: 'Leave request cancelled successfully',
        leave
    });
});

/**
 * @swagger
 * /leaves/stats:
 *   get:
 *     summary: Get leave statistics for employee
 *     tags: [Leave]
 *     security:
 *       - bearerAuth: []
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
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getMyLeaveStats = asyncHandler(async (req, res, next) => {
    const stats = await leaveService.getUserLeaveStats(req.user.id);
    
    res.status(200).json({
        success: true,
        data: stats
    });
});

exports.getUserLeaveStats = asyncHandler(async (req, res, next) => {
    const stats = await leaveService.getUserLeaveStats(req.params.userId);
    
    res.status(200).json({
        success: true,
        data: stats
    });
});

/**
 * DELETE /leaves/:id — Delete a pending leave request (HR/Admin only)
 */
exports.deleteLeaveRequest = asyncHandler(async (req, res, next) => {
    const leave = await leaveService.deleteLeave(req.params.id, req.user.role, req.user.id);

    res.status(200).json({
        success: true,
        message: 'Leave request deleted successfully',
        leave
    });
});
