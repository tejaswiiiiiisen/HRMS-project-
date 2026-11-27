const express = require('express');
const router = express.Router();
const assetController = require('../controllers/asset');
const { authenticate, authorize } = require('../middlewares/auth');
const excelUpload = require('../middlewares/excelUpload');

router.use(authenticate);

// Everyone can view their dashboard
router.get('/', assetController.getDashboardData);

// Only Admins and HR can manage assets
router.post('/', authorize('admin', 'hr'), assetController.createAsset);
router.post('/upload', authorize('admin', 'hr'), excelUpload, assetController.uploadAssetsFile);
router.post('/validate', authorize('admin', 'hr'), assetController.validateImport);
router.post('/import', authorize('admin', 'hr'), assetController.importAssets);
router.get('/import-history', authorize('admin', 'hr'), assetController.getImportHistory);
router.post('/import-errors/export', authorize('admin', 'hr'), assetController.exportImportErrors);
router.get('/import-template', authorize('admin', 'hr'), assetController.downloadImportTemplate);
router.put('/:id/assign', authorize('admin', 'hr'), assetController.assignAsset);
router.put('/:id/status', authorize('admin', 'hr'), assetController.updateStatus);
router.delete('/:id', authorize('admin', 'hr'), assetController.deleteAsset);

module.exports = router;