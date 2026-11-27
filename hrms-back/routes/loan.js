// hrms-back/routes/loan.js
const express = require('express');
const router = express.Router();
const loanController = require('../controllers/loan');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// Everyone can view their dashboard and apply
router.get('/', loanController.getDashboardData);
router.post('/', loanController.applyForLoan);
router.post('/apply', loanController.applyForLoan);

// Everyone can cancel their pending loan request
router.post('/:id/cancel', loanController.cancelLoanRequest);

// Only Admins and HR can review, foreclose, or pause loans
router.put('/:id/review', authorize('admin', 'hr'), loanController.reviewLoanRequest);
router.put('/:id/status', authorize('admin', 'hr'), loanController.updateLoanStatus);
router.post('/:id/foreclose', authorize('admin', 'hr'), loanController.forecloseLoan);
router.post('/:id/pause-emi', authorize('admin', 'hr'), loanController.togglePauseEmi);

module.exports = router;