const express = require('express');
const router = express.Router();
const resignationController = require('../controllers/resignation');
const { authenticate, authorize } = require('../middlewares/auth');

// All routes require authentication
router.use(authenticate);

// Employee: Submit a resignation
router.post('/', resignationController.submitResignation);

// Employee: Get own resignation status
router.get('/me', resignationController.getMyResignation);

// Admin/HR: List all resignations
router.get('/', authorize('Admin', 'HR'), resignationController.getAllResignations);

// Admin/HR: Approve or reject a resignation
router.patch('/:id/review', authorize('Admin', 'HR'), resignationController.reviewResignation);

module.exports = router;
