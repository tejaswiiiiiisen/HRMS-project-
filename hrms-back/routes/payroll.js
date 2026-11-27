const express = require('express');
const router = express.Router();
const payrollController = require('../controllers/payroll');
const { authenticate, authorize } = require('../middlewares/auth');

// Apply authentication to all payroll endpoints
router.use(authenticate);

// --- Employee Routes (Anyone authenticated: employee, admin, hr) ---
router.get('/my-slips', authorize('employee', 'admin', 'hr'), payrollController.getMyPayslips);
router.get('/payslip/:recordId/download', authorize('employee', 'admin', 'hr'), payrollController.downloadPayslip);

// --- Financial Admin Routes (HR Only) ---
router.get('/by-period', authorize('hr', 'admin'), payrollController.getBatchRecordsByPeriod);
router.get('/export-excel', authorize('hr', 'admin'), payrollController.exportBatchExcel);
router.get('/batches', authorize('hr', 'admin'), payrollController.getPayrollBatches);
router.get('/batches/:batchId/records', authorize('hr', 'admin'), payrollController.getBatchRecords);
router.post('/run', authorize('hr', 'admin'), payrollController.runBatch);
router.get('/real-time', authorize('hr', 'admin'), payrollController.getRealTimeAccrual);
router.get('/history', authorize('hr', 'admin'), payrollController.getPayrollHistory);
router.post('/finalize-month', authorize('hr', 'admin'), payrollController.finalizeMonth);
router.post('/payslip/:recordId/send-email', authorize('hr', 'admin'), payrollController.sendPayslipEmail);

module.exports = router;