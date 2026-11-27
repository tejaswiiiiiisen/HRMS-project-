const express = require('express');
const router = express.Router();
const assetCategoryController = require('../controllers/assetCategory');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// All authenticated users can view categories
router.get('/', assetCategoryController.getCategories);
router.get('/:id', assetCategoryController.getCategoryById);

// Only Admins and HR can manage categories
router.post('/', authorize('admin', 'hr'), assetCategoryController.createCategory);
router.put('/:id', authorize('admin', 'hr'), assetCategoryController.updateCategory);
router.delete('/:id', authorize('admin', 'hr'), assetCategoryController.deleteCategory);

module.exports = router;
