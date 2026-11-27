const noticeService = require("../services/noticeService");
const asyncHandler = require("../utils/asyncHandler");

// @desc    Create a new notice
// @route   POST /api/notices
// @access  Private (Admin/HR)
exports.createNotice = asyncHandler(async (req, res, next) => {
    // We pass req.body, req.file (from Multer), and req.user.id
    const notice = await noticeService.createNotice(req.body, req.file, req.user.id);

    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        orgId: req.user.organizationId,
        title: 'New Notice Posted',
        message: `A new notice titled "${notice.title}" has been published.`,
        type: 'Notice',
        link: '/notices'
    });

    res.status(201).json({
        success: true,
        message: 'Notice created successfully',
        data: notice,
    });
});

// @desc    Get all notices (with pagination & filtering)
// @route   GET /api/notices
// @access  Private
exports.getNotices = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const category = req.query.category;

    const result = await noticeService.getNotices(category, page, limit);

    res.status(200).json({
        success: true,
        count: result.notices.length,
        data: result.notices,
        pagination: result.pagination
    });
});

// @desc    Get dashboard statistics for notices
// @route   GET /api/notices/stats
// @access  Private
exports.getNoticeStats = asyncHandler(async (req, res, next) => {
    const stats = await noticeService.getNoticeStats();

    res.status(200).json({
        success: true,
        data: stats,
    });
});

// @desc    Update a notice
// @route   PUT /api/notices/:id
// @access  Private (Original Publisher only)
exports.updateNotice = asyncHandler(async (req, res, next) => {
    const notice = await noticeService.updateNotice(req.params.id, req.body, req.file, req.user.id, req.user.role);

    res.status(200).json({
        success: true,
        message: 'Notice updated successfully',
        data: notice,
    });
});

// @desc    Delete a notice
// @route   DELETE /api/notices/:id
// @access  Private (Admin/HR only)
exports.deleteNotice = asyncHandler(async (req, res, next) => {
    await noticeService.deleteNotice(req.params.id, req.user.role);

    res.status(200).json({
        success: true,
        message: 'Notice deleted successfully'
    });
});

// @desc    Toggle pin status of a notice
// @route   PATCH /api/notices/:id/pin
// @access  Private (Admin/HR only)
exports.toggleNoticePin = asyncHandler(async (req, res, next) => {
    const notice = await noticeService.toggleNoticePin(req.params.id, req.user.role);

    res.status(200).json({
        success: true,
        message: notice.isPinned ? 'Notice Pinned' : 'Notice Unpinned',
        data: notice,
    });
});