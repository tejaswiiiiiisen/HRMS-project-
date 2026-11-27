const express = require('express');
const {
    createShift,
    getShifts,
    getShiftById,
    updateShift,
    deleteShift
} = require('../controllers/shift');
const { authenticate, authorize } = require('../middlewares/auth');

const router = express.Router();

// All shift routes require authentication
router.use(authenticate);

// Read operations: Open to any authenticated user (needed for dropdown lists)
router.get('/', getShifts);
router.get('/:id', getShiftById);

// Write operations: Strictly restricted to admin role
router.post('/', authorize('admin'), createShift);
router.put('/:id', authorize('admin'), updateShift);
router.delete('/:id', authorize('admin'), deleteShift);

module.exports = router;
