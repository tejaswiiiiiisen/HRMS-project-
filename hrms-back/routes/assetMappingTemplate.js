const express = require('express');
const router = express.Router();
const controller = require('../controllers/assetMappingTemplate');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// Allow Admins and HR to manage asset mapping templates
router.get('/', authorize('admin', 'hr'), controller.listTemplates);
router.post('/', authorize('admin', 'hr'), controller.createTemplate);
router.get('/:id', authorize('admin', 'hr'), controller.getTemplateById);
router.put('/:id', authorize('admin', 'hr'), controller.updateTemplate);
router.delete('/:id', authorize('admin', 'hr'), controller.deleteTemplate);

module.exports = router;
