// hrms-back/controllers/loan.js
const loanService = require('../services/loanService');
const asyncHandler = require('../utils/asyncHandler');

exports.getDashboardData = asyncHandler(async (req, res, next) => {
    // Pass query parameters (page, limit, search, status, type) down to the service
    const data = await loanService.getDashboardData(req.user.id, req.user.role, req.query, req.user.organizationId);
    
    res.status(200).json({
        success: true,
        ...data
    });
});

exports.applyForLoan = asyncHandler(async (req, res, next) => {
    let targetUserId = req.user.id;
    if (['admin', 'hr', 'superadmin'].includes(req.user.role.toLowerCase()) && (req.body.user || req.body.employeeId)) {
        targetUserId = req.body.user || req.body.employeeId;
        // Verify tenant match
        if (req.user.organizationId) {
            const User = require('../models/User');
            const targetUser = await User.findById(targetUserId);
            if (!targetUser || !targetUser.organizationId || targetUser.organizationId.toString() !== req.user.organizationId.toString()) {
                return res.status(403).json({
                    success: false,
                    message: 'Access Denied: You do not have permission to apply for a loan for this employee'
                });
            }
        }
    }

    const loan = await loanService.applyForLoan(targetUserId, req.body);
    
    res.status(201).json({
        success: true,
        message: 'Loan application submitted successfully',
        loan
    });
});

// Admin/HR specific route
exports.reviewLoanRequest = asyncHandler(async (req, res, next) => {
    const { action } = req.body; // 'approve' or 'reject'
    
    const loan = await loanService.reviewLoan(req.params.id, req.user.id, action, req.body, req.user.organizationId);
    
    res.status(200).json({
        success: true,
        message: `Loan successfully reviewed`,
        loan
    });
});

// Update Loan Status endpoint (PUT /api/loans/:id/status)
exports.updateLoanStatus = asyncHandler(async (req, res, next) => {
    const { status } = req.body; // e.g. 'Approved' or 'Rejected'
    const action = status === 'Approved' ? 'approve' : (status === 'Rejected' ? 'reject' : null);
    
    if (!action) {
        return res.status(400).json({
            success: false,
            message: 'Invalid status value. Expected "Approved" or "Rejected"'
        });
    }

    const loan = await loanService.reviewLoan(req.params.id, req.user.id, action, req.body, req.user.organizationId);

    res.status(200).json({
        success: true,
        message: `Loan status successfully updated to ${status}`,
        loan
    });
});

// Employee self-cancel route
exports.cancelLoanRequest = asyncHandler(async (req, res, next) => {
    const loan = await loanService.cancelLoan(req.params.id, req.user.id);
    
    res.status(200).json({
        success: true,
        message: 'Loan request successfully cancelled',
        loan
    });
});

// Admin/HR foreclose route
exports.forecloseLoan = asyncHandler(async (req, res, next) => {
    const loan = await loanService.forecloseLoan(req.params.id, req.user.id, req.user.organizationId);
    
    res.status(200).json({
        success: true,
        message: 'Loan foreclosed successfully',
        loan
    });
});

// Admin/HR pause-emi toggle route
exports.togglePauseEmi = asyncHandler(async (req, res, next) => {
    const { isPaused } = req.body;
    
    const loan = await loanService.togglePauseEmi(req.params.id, isPaused, req.user.id, req.user.organizationId);
    
    res.status(200).json({
        success: true,
        message: `EMI recovery ${isPaused ? 'paused' : 'resumed'} successfully`,
        loan
    });
});