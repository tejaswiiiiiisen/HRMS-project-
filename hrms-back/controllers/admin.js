const adminService = require('../services/adminService');
const hrService = require('../services/hrService'); // Reusing HR logic for basic reads/updates
const employeeService = require('../services/employeeService'); // Reusing Employee logic for pagination
const asyncHandler = require('../utils/asyncHandler');

/**
 * @swagger
 * /admin/users:
 *   get:
 *     summary: Get all users (Admin can see all users including inactive)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: role
 *         schema:
 *           type: string
 *           enum: [Employee, Manager, HR, Admin]
 *         description: Filter by role
 *       - in: query
 *         name: team
 *         schema:
 *           type: string
 *         description: Filter by team
 *       - in: query
 *         name: isActive
 *         schema:
 *           type: boolean
 *         description: Filter by active status
 *     responses:
 *       200:
 *         description: Users retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                 users:
 *                   type: array
 *                   items:
 *                     $ref: '#/components/schemas/User'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getAllUsers = asyncHandler(async (req, res, next) => {
    // We can perfectly reuse the paginated employee fetcher we built earlier!
    const data = await employeeService.getEmployees(req.user, req.query);
    res.status(200).json({ success: true, ...data });
});
/**
 * @swagger
 * /admin/users:
 *   post:
 *     summary: Create a new user (Admin can create any role including Admin/HR)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: User created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   $ref: '#/components/schemas/User'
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
exports.createUser = asyncHandler(async (req, res, next) => {
    req.body.organizationId = req.user?.organizationId;

    const { checkEmployeeLimit } = require('../utils/orgLimit');
    const targetRole = (req.body.role || 'employee').toLowerCase();
    if (targetRole !== 'admin') {
        await checkEmployeeLimit(req.body.organizationId);
    }

    const user = await adminService.createUser(req.body);
    res.status(201).json({ success: true, message: 'User created successfully', user });
});

/**
 * @swagger
 * /admin/users/{id}:
 *   get:
 *     summary: Get user by ID
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     responses:
 *       200:
 *         description: User retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       404:
 *         description: User not found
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
exports.getUserById = asyncHandler(async (req, res, next) => {
    const user = await hrService.getEmployeeById(req.params.id);
    res.status(200).json({ success: true, user });
});

/**
 * @swagger
 * /admin/users/{id}:
 *   put:
 *     summary: Update user (Admin can update any user)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               role:
 *                 type: string
 *                 enum: [Employee, Manager, HR, Admin]
 *               team:
 *                 type: string
 *               profile:
 *                 type: object
 *     responses:
 *       200:
 *         description: User updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       404:
 *         description: User not found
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
exports.updateUser = asyncHandler(async (req, res, next) => {
    // Admin bypasses the HR restrictions using the raw update
    const user = await adminService.updateUser(req.params.id, req.body);
    res.status(200).json({ success: true, message: 'User updated successfully', user });
});

/**
 * @swagger
 * /admin/users/{id}:
 *   delete:
 *     summary: Delete user (hard delete - Admin only)
 *     description: Cannot delete your own account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     responses:
 *       200:
 *         description: User deleted successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       400:
 *         description: Bad request - cannot delete own account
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
exports.deleteUser = asyncHandler(async (req, res, next) => {
    await adminService.deleteUser(req.params.id, req.user.id);
    res.status(200).json({ success: true, message: 'User and session tokens deleted successfully' });
});

/**
 * @swagger
 * /admin/users/{id}/deactivate:
 *   patch:
 *     summary: Deactivate user (soft delete)
 *     description: Cannot deactivate your own account
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     responses:
 *       200:
 *         description: User deactivated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Bad request - cannot deactivate own account
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: User not found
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
exports.deactivateUser = asyncHandler(async (req, res, next) => {
    const user = await hrService.toggleEmployeeStatus(req.params.id, false);
    res.status(200).json({ success: true, message: 'User deactivated successfully', user });
});

/**
 * @swagger
 * /admin/users/{id}/activate:
 *   patch:
 *     summary: Activate user
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     responses:
 *       200:
 *         description: User activated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 user:
 *                   $ref: '#/components/schemas/User'
 *       404:
 *         description: User not found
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
exports.activateUser = asyncHandler(async (req, res, next) => {
    const user = await hrService.toggleEmployeeStatus(req.params.id, true);
    res.status(200).json({ success: true, message: 'User activated successfully', user });
});

/**
 * @swagger
 * /admin/stats:
 *   get:
 *     summary: Get system statistics
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: System statistics retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 totalUsers:
 *                   type: integer
 *                 activeUsers:
 *                   type: integer
 *                 inactiveUsers:
 *                   type: integer
 *                 usersByRole:
 *                   type: object
 *                   additionalProperties:
 *                     type: integer
 *                 usersByTeam:
 *                   type: object
 *                   additionalProperties:
 *                     type: integer
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getSystemStats = asyncHandler(async (req, res, next) => {
    const stats = await adminService.getSystemStats(req.user.role, req.user.team);
    res.status(200).json({ success: true, ...stats });
});

/**
 * @swagger
 * /admin/users/{id}/password:
 *   put:
 *     summary: Update user password (Admin can reset any user's password)
 *     tags: [Admin]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: User ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - newPassword
 *             properties:
 *               newPassword:
 *                 type: string
 *                 format: password
 *                 minLength: 6
 *     responses:
 *       200:
 *         description: Password updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       400:
 *         description: Bad request - password validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: User not found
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
exports.updateUserPassword = asyncHandler(async (req, res, next) => {
    await adminService.updateUserPassword(req.params.id, req.body.newPassword);
    res.status(200).json({ success: true, message: 'Password updated successfully. User active sessions terminated.' });
});