const express = require('express');
const router = express.Router();
const multer = require('multer');
const holidayController = require('../controllers/holiday');
const { authenticate, authorize } = require('../middlewares/auth');

// Multer memory storage for bulk import (file stays in memory for parsing)
const importUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit for import files
    fileFilter: (req, file, cb) => {
        const allowed = [
            'text/csv',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        ];
        if (allowed.includes(file.mimetype) || file.originalname.match(/\.(csv|xlsx|xls)$/i)) {
            cb(null, true);
        } else {
            cb(new Error('Only CSV and Excel files are allowed'), false);
        }
    }
});

// All holiday routes require authentication
router.use(authenticate);

// --- Read Routes (All authenticated users) ---
router.get('/', holidayController.listHolidays);
router.get('/:id', holidayController.getHoliday);

// --- Write Routes (Admin and HR only) ---
router.post('/', authorize('admin', 'hr'), holidayController.createHoliday);
router.put('/:id', authorize('admin', 'hr'), holidayController.updateHoliday);
router.delete('/:id', authorize('admin', 'hr'), holidayController.deleteHoliday);
router.patch('/:id/restore', authorize('admin', 'hr'), holidayController.restoreHoliday);

// --- Bulk Import (Admin and HR only) ---
router.post('/bulk-import', authorize('admin', 'hr'), importUpload.single('file'), holidayController.bulkImport);

module.exports = router;
