const express = require('express');
const router = express.Router();
const departmentController = require('../controllers/department');
const { authenticate, authorize, requirePermission } = require('../middlewares/auth');

router.use(authenticate);

router.get('/', departmentController.getDepartments);
router.post('/', requirePermission('departments:create'), departmentController.createDepartment);
router.put('/:id', requirePermission('departments:update'), departmentController.updateDepartment);
router.delete('/:id', requirePermission('departments:delete'), departmentController.deleteDepartment);

module.exports = router;
