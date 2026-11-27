const Resignation = require('../models/Resignation');
const asyncHandler = require('../utils/asyncHandler');

/**
 * POST /api/resignations
 * Employee submits a resignation request.
 */
exports.submitResignation = asyncHandler(async (req, res) => {
    const userId = req.user._id || req.user.id;
    const organizationId = req.user.organizationId;

    // Check for existing pending or approved resignation
    const existing = await Resignation.findOne({
        user: userId,
        status: { $in: ['Pending', 'Approved'] }
    });

    if (existing) {
        return res.status(400).json({
            success: false,
            message: existing.status === 'Pending'
                ? 'You already have a pending resignation request.'
                : 'Your resignation has already been approved.'
        });
    }

    const { reason } = req.body;

    if (!reason || !reason.trim()) {
        return res.status(400).json({
            success: false,
            message: 'A reason for resignation is required.'
        });
    }

    // Auto-calculate last working date: 30 days from today (notice period)
    const lastWorkingDate = new Date();
    lastWorkingDate.setDate(lastWorkingDate.getDate() + 30);

    const resignation = await Resignation.create({
        user: userId,
        organizationId,
        reason: reason.trim(),
        lastWorkingDate
    });

    res.status(201).json({
        success: true,
        message: 'Resignation request submitted successfully.',
        data: resignation
    });
});

/**
 * GET /api/resignations/me
 * Get the current user's latest resignation status.
 */
exports.getMyResignation = asyncHandler(async (req, res) => {
    const userId = req.user._id || req.user.id;

    const resignation = await Resignation.findOne({
        user: userId,
        status: { $in: ['Pending', 'Approved'] }
    })
    .sort({ createdAt: -1 })
    .populate('reviewedBy', 'name role');

    res.status(200).json({
        success: true,
        data: resignation // null if no active resignation
    });
});

/**
 * GET /api/resignations
 * Admin/HR: List all resignation requests for the organization.
 */
exports.getAllResignations = asyncHandler(async (req, res) => {
    const organizationId = req.user.organizationId;

    const resignations = await Resignation.find({ organizationId })
        .sort({ createdAt: -1 })
        .populate('user', 'name email role employeeId profile.avatar')
        .populate('reviewedBy', 'name role');

    res.status(200).json({
        success: true,
        data: resignations
    });
});

/**
 * PATCH /api/resignations/:id/review
 * Admin/HR: Approve or reject a resignation.
 * Body: { action: 'Approved' | 'Rejected', adminRemarks?: string }
 */
exports.reviewResignation = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { action, adminRemarks } = req.body;

    if (!['Approved', 'Rejected'].includes(action)) {
        return res.status(400).json({
            success: false,
            message: 'Action must be either "Approved" or "Rejected".'
        });
    }

    const resignation = await Resignation.findById(id);

    if (!resignation) {
        return res.status(404).json({
            success: false,
            message: 'Resignation request not found.'
        });
    }

    if (resignation.status !== 'Pending') {
        return res.status(400).json({
            success: false,
            message: `This resignation has already been ${resignation.status.toLowerCase()}.`
        });
    }

    resignation.status = action;
    resignation.reviewedBy = req.user._id || req.user.id;
    resignation.reviewedAt = new Date();
    if (adminRemarks) resignation.adminRemarks = adminRemarks.trim();

    await resignation.save();

    res.status(200).json({
        success: true,
        message: `Resignation ${action.toLowerCase()} successfully.`,
        data: resignation
    });
});
