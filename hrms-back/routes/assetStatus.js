const express = require('express');
const router = express.Router();
const assetStatusController = require('../controllers/assetStatus');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// All authenticated users can view statuses
router.get('/', assetStatusController.getStatuses);
router.get('/:id', assetStatusController.getStatusById);

// Only Admins and HR can manage statuses
router.post('/', authorize('admin', 'hr'), assetStatusController.createStatus);
router.put('/:id', authorize('admin', 'hr'), assetStatusController.updateStatus);
router.delete('/:id', authorize('admin', 'hr'), assetStatusController.deleteStatus);

module.exports = router;
