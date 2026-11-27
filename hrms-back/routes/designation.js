const express = require('express');
const router = express.Router();
const designationController = require('../controllers/designation');
const { authenticate, requirePermission } = require('../middlewares/auth');

router.use(authenticate);

router.get('/', designationController.getDesignations);
router.get('/department/:departmentId', designationController.getDesignationsByDepartment);
router.post('/', requirePermission('designations:create'), designationController.createDesignation);
router.put('/:id', requirePermission('designations:update'), designationController.updateDesignation);
router.delete('/:id', requirePermission('designations:delete'), designationController.deleteDesignation);

module.exports = router;
