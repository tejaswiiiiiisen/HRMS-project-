const express = require('express')
const router = express.Router()
const adminController = require('../controllers/admin')
const { authenticate, authorize } = require('../middlewares/auth')
const { verifyTenantAccess } = require('../middlewares/tenant')

// All Admin routes require authentication and Admin role (superadmin is auto-allowed in authorize)
router.use(authenticate)
router.use(authorize('Admin'))

// User management routes
router.get('/users', adminController.getAllUsers)
router.post('/users', adminController.createUser)

// Resource-specific routes with tenant isolation verification
router.get('/users/:id', verifyTenantAccess(['User']), adminController.getUserById)
router.put('/users/:id', verifyTenantAccess(['User']), adminController.updateUser)
router.delete('/users/:id', verifyTenantAccess(['User']), adminController.deleteUser)
router.patch('/users/:id/deactivate', verifyTenantAccess(['User']), adminController.deactivateUser)
router.patch('/users/:id/activate', verifyTenantAccess(['User']), adminController.activateUser)
router.put('/users/:id/password', verifyTenantAccess(['User']), adminController.updateUserPassword)

// System management routes
router.get('/stats', adminController.getSystemStats)

module.exports = router
