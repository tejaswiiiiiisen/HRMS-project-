const Notice = require("../models/Notice");
const AppError = require("../utils/AppError");

/**
 * Creates a new company announcement/notice.
 */
exports.createNotice = async (payload, file, authorId) => {
    const { title, content, category, isPinned } = payload;

    if (!title || !content || !category) {
        throw new AppError("Title, content, and category are required", 400);
    }

    const noticeData = {
        title,
        content,
        category,
        isPinned: isPinned === "true", 
        author: authorId,
    };

    if (file) {
        noticeData.attachmentUrl = `/uploads/${file.filename}`;
    }

    const notice = await Notice.create(noticeData);
    
    // FIX: Using 'name email' to match the upgraded User schema
    return await notice.populate("author", "name email profile.avatar"); 
};

/**
 * Fetches notices with optional category filtering and pagination.
 */
exports.getNotices = async (category, page = 1, limit = 10) => {
    const query = {};

    if (category && category.toLowerCase() !== "all") {
        query.category = category;
    }

    const skip = (page - 1) * limit;
    const totalEntries = await Notice.countDocuments(query);

    const notices = await Notice.find(query)
        // FIX: Using 'name email' to match the upgraded User schema
        .populate("author", "name email profile.avatar") 
        .sort({ isPinned: -1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    return {
        notices,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalEntries / limit),
            totalEntries,
            entriesPerPage: limit
        }
    };
};

/**
 * Generates Notice Dashboard Statistics.
 */
exports.getNoticeStats = async () => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const stats = await Notice.aggregate([
        {
            $facet: {
                totalNotices: [{ $count: "count" }],
                pinnedImportant: [
                    { $match: { isPinned: true } },
                    { $count: "count" },
                ],
                upcomingEvents: [
                    { $match: { category: "Events" } }, // Matches the 'Events' schema enum casing
                    { $count: "count" },
                ],
                thisMonth: [
                    { $match: { createdAt: { $gte: startOfMonth } } },
                    { $count: "count" },
                ],
            },
        },
    ]);

    return {
        totalNotices: stats[0].totalNotices[0]?.count || 0,
        pinnedImportant: stats[0].pinnedImportant[0]?.count || 0,
        upcomingEvents: stats[0].upcomingEvents[0]?.count || 0,
        thisMonth: stats[0].thisMonth[0]?.count || 0,
    };
};

/**
 * Updates an existing notice. Only the original publisher or Superadmin can modify.
 */
exports.updateNotice = async (noticeId, payload, file, userId, userRole) => {
    const notice = await Notice.findById(noticeId);
    if (!notice) {
        throw new AppError("Notice not found", 404);
    }

    // Only the original publisher or Superadmin can modify the notice
    const isSuperAdmin = userRole && userRole.toLowerCase() === "superadmin";
    if (notice.author.toString() !== userId.toString() && !isSuperAdmin) {
        throw new AppError("Only the original publisher or Superadmin can modify this notice", 403);
    }

    const { title, content, category, isPinned } = payload;
    if (title) notice.title = title;
    if (content) notice.content = content;
    if (category) notice.category = category;
    if (isPinned !== undefined) {
        notice.isPinned = isPinned === "true" || isPinned === true;
    }

    if (file) {
        notice.attachmentUrl = `/uploads/${file.filename}`;
    }

    await notice.save();
    return await notice.populate("author", "name email profile.avatar");
};

/**
 * Deletes a notice. Only Admin, HR or Superadmin can delete.
 */
exports.deleteNotice = async (noticeId, userRole) => {
    const notice = await Notice.findById(noticeId);
    if (!notice) {
        throw new AppError("Notice not found", 404);
    }

    // Admin, HR or Superadmin can delete the notice
    const role = userRole?.toLowerCase();
    if (role !== "admin" && role !== "hr" && role !== "superadmin") {
        throw new AppError("Only Admin, HR, or Superadmin can delete notices", 403);
    }

    await notice.deleteOne();
    return { success: true };
};

/**
 * Toggles the pinned status of a notice.
 */
exports.toggleNoticePin = async (noticeId, userRole) => {
    const notice = await Notice.findById(noticeId);
    if (!notice) {
        throw new AppError("Notice not found", 404);
    }

    const role = userRole?.toLowerCase();
    if (role !== "admin" && role !== "hr" && role !== "superadmin") {
        throw new AppError("Only Admin, HR, or Superadmin can pin/unpin notices", 403);
    }

    notice.isPinned = !notice.isPinned;
    await notice.save();

    return await notice.populate("author", "name email profile.avatar");
};