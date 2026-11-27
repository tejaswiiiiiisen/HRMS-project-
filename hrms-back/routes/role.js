const express = require('express');
const router = express.Router();
const roleController = require('../controllers/role');
const { authenticate, authorize } = require('../middlewares/auth');

// All role routes require authentication
router.use(authenticate);

// Listing roles and permissions is available to all authenticated employees
router.get('/', roleController.getRoles);
router.get('/permissions', roleController.getPermissionsList);

// Mutating custom roles is restricted to Super Admin only
router.post('/', authorize('superadmin'), roleController.createRole);
router.put('/:id', authorize('superadmin'), roleController.updateRole);
router.delete('/:id', authorize('superadmin'), roleController.deleteRole);

module.exports = router;
