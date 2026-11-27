const express = require('express');
const { getNotices, createNotice, getNoticeStats, updateNotice, deleteNotice, toggleNoticePin } = require('../controllers/notice');
const { authenticate, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');

const router = express.Router();

// Apply protection to all routes below
router.use(authenticate);
router.route('/stats').get(getNoticeStats);

router
  .route('/')
  .get(getNotices) // All authenticated users can read
  .post(authorize('admin', 'hr'), upload.single('attachment'), createNotice); // Only Admin/HR can create

router
  .route('/:id')
  .put(upload.single('attachment'), updateNotice) // Original publisher checked inside controller
  .delete(deleteNotice); // Admin/HR checked inside controller

router.patch('/:id/pin', authorize('admin', 'hr'), toggleNoticePin);

module.exports = router;