const hrService = require('../services/hrService');
const asyncHandler = require('../utils/asyncHandler');

/**
 * @swagger
 * /hr/employees:
 *   get:
 *     summary: Get all employees (HR can see all active employees)
 *     tags: [HR]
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
 *         description: Employees retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 count:
 *                   type: integer
 *                 employees:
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
exports.getAllEmployees = asyncHandler(async (req, res, next) => {
    const filters = { ...req.query, organizationId: req.user.organizationId };
    const employees = await hrService.getAllEmployees(filters);
    res.status(200).json({ success: true, count: employees.length, employees });
});

/**
 * @swagger
 * /hr/employees:
 *   post:
 *     summary: Create a new employee (HR can create employees)
 *     description: HR cannot create Admin users
 *     tags: [HR]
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
 *         description: Employee created successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 employee:
 *                   $ref: '#/components/schemas/User'
 *       400:
 *         description: Bad request - validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden - HR cannot create Admin users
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
exports.createEmployee = asyncHandler(async (req, res, next) => {
    req.body.organizationId = req.user?.organizationId;
    
    const { checkEmployeeLimit } = require('../utils/orgLimit');
    const targetRole = (req.body.role || 'employee').toLowerCase();
    if (targetRole !== 'admin') {
        await checkEmployeeLimit(req.body.organizationId);
    }

    const employee = await hrService.createEmployee(req.body);
    res.status(201).json({ success: true, message: 'Employee created successfully', employee });
});

/**
 * @swagger
 * /hr/employees/{id}:
 *   get:
 *     summary: Get employee by ID
 *     tags: [HR]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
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
exports.getEmployeeById = asyncHandler(async (req, res, next) => {
    const employee = await hrService.getEmployeeById(req.params.id, req.user.organizationId);
    res.status(200).json({ success: true, employee });
});

/**
 * @swagger
 * /hr/employees/{id}:
 *   put:
 *     summary: Update employee (HR can update employee details)
 *     description: HR cannot change role to Admin
 *     tags: [HR]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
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
 *                 enum: [Employee, Manager, HR]
 *               team:
 *                 type: string
 *               profile:
 *                 type: object
 *     responses:
 *       200:
 *         description: Employee updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 employee:
 *                   $ref: '#/components/schemas/User'
 *       403:
 *         description: Forbidden - HR cannot assign Admin role
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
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
exports.updateEmployee = asyncHandler(async (req, res, next) => {
    const employee = await hrService.updateEmployee(req.params.id, req.body, req.user.organizationId);
    res.status(200).json({ success: true, message: 'Employee updated successfully', employee });
});

/**
 * @swagger
 * /hr/employees/{id}/deactivate:
 *   patch:
 *     summary: Deactivate employee (soft delete)
 *     tags: [HR]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee deactivated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 employee:
 *                   $ref: '#/components/schemas/User'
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
exports.deactivateEmployee = asyncHandler(async (req, res, next) => {
    const employee = await hrService.toggleEmployeeStatus(req.params.id, false, req.user.organizationId);
    res.status(200).json({ success: true, message: 'Employee deactivated successfully', employee });
});

/**
 * @swagger
 * /hr/employees/{id}/activate:
 *   patch:
 *     summary: Activate employee
 *     tags: [HR]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee activated successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *                 employee:
 *                   $ref: '#/components/schemas/User'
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
exports.activateEmployee = asyncHandler(async (req, res, next) => {
    const employee = await hrService.toggleEmployeeStatus(req.params.id, true, req.user.organizationId);
    res.status(200).json({ success: true, message: 'Employee activated successfully', employee });
});

/**
 * @swagger
 * /hr/teams/{team}/employees:
 *   get:
 *     summary: Get employees by team
 *     tags: [HR]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: team
 *         required: true
 *         schema:
 *           type: string
 *         description: Team name
 *     responses:
 *       200:
 *         description: Employees retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 team:
 *                   type: string
 *                 count:
 *                   type: integer
 *                 employees:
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
exports.getEmployeesByTeam = asyncHandler(async (req, res, next) => {
    const employees = await hrService.getEmployeesByTeam(req.params.team, req.user.organizationId);
    res.status(200).json({ success: true, team: req.params.team, count: employees.length, employees });
});
