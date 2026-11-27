const express = require('express')
const router = express.Router()
const hrController = require('../controllers/hr')
const { authenticate, authorize } = require('../middlewares/auth')
const { verifyTenantAccess } = require('../middlewares/tenant')

// All HR routes require authentication and HR/Admin role
router.use(authenticate)
router.use(authorize('HR', 'Admin'))

// Employee management routes
router.get('/employees', hrController.getAllEmployees)
router.post('/employees', hrController.createEmployee)

// Resource-specific routes with tenant isolation verification
router.get('/employees/:id', verifyTenantAccess(['User']), hrController.getEmployeeById)
router.put('/employees/:id', verifyTenantAccess(['User']), hrController.updateEmployee)
router.patch('/employees/:id/deactivate', verifyTenantAccess(['User']), hrController.deactivateEmployee)
router.patch('/employees/:id/activate', verifyTenantAccess(['User']), hrController.activateEmployee)
router.get('/teams/:team/employees', hrController.getEmployeesByTeam)

module.exports = router
