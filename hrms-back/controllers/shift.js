const shiftService = require('../services/shiftService');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Create a shift
// @route   POST /api/shifts
// @access  Private (Admin only)
exports.createShift = asyncHandler(async (req, res, next) => {
    const shift = await shiftService.createShift(req.user.id, req.body);
    res.status(201).json({
        success: true,
        message: 'Shift created successfully',
        data: shift
    });
});

// @desc    Get all shifts
// @route   GET /api/shifts
// @access  Private (Authenticated users)
exports.getShifts = asyncHandler(async (req, res, next) => {
    const shifts = await shiftService.getShifts();
    res.status(200).json({
        success: true,
        data: shifts
    });
});

// @desc    Get a single shift
// @route   GET /api/shifts/:id
// @access  Private (Authenticated users)
exports.getShiftById = asyncHandler(async (req, res, next) => {
    const shift = await shiftService.getShiftById(req.params.id);
    res.status(200).json({
        success: true,
        data: shift
    });
});

// @desc    Update a shift
// @route   PUT /api/shifts/:id
// @access  Private (Admin only)
exports.updateShift = asyncHandler(async (req, res, next) => {
    const shift = await shiftService.updateShift(req.params.id, req.body);
    res.status(200).json({
        success: true,
        message: 'Shift updated successfully',
        data: shift
    });
});

// @desc    Delete a shift
// @route   DELETE /api/shifts/:id
// @access  Private (Admin only)
exports.deleteShift = asyncHandler(async (req, res, next) => {
    await shiftService.deleteShift(req.params.id);
    res.status(200).json({
        success: true,
        message: 'Shift deleted successfully'
    });
});
