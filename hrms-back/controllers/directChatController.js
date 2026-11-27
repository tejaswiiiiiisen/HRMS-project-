const DirectMessage = require('../models/DirectMessage');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const notificationService = require('../services/notificationService');

/**
 * Get all conversations for the logged-in user with latest message & unread count
 */
exports.getConversations = asyncHandler(async (req, res, next) => {
    const currentUserId = req.user.id;
    const orgId = req.user.organizationId;

    if (!orgId) {
        return res.status(200).json({ success: true, conversations: [] });
    }

    // Fetch all active users in the same organization (excluding self)
    const users = await User.find({
        organizationId: orgId,
        _id: { $ne: currentUserId },
        isActive: true
    }).select('name email role profile.avatar status').lean();

    // For each user, fetch the latest message and unread count
    const conversationsPromises = users.map(async (otherUser) => {
        const otherUserId = otherUser._id;

        const latestMsg = await DirectMessage.findOne({
            $or: [
                { sender: currentUserId, receiver: otherUserId },
                { sender: otherUserId, receiver: currentUserId }
            ]
        }).sort({ createdAt: -1 }).lean();

        const unreadCount = await DirectMessage.countDocuments({
            sender: otherUserId,
            receiver: currentUserId,
            read: false
        });

        return {
            user: {
                id: otherUser._id,
                _id: otherUser._id,
                name: otherUser.name,
                email: otherUser.email,
                role: otherUser.role,
                avatar: otherUser.profile?.avatar || null
            },
            latestMessage: latestMsg ? {
                id: latestMsg._id,
                text: latestMsg.text,
                media: latestMsg.media || [],
                sender: latestMsg.sender,
                createdAt: latestMsg.createdAt,
                read: latestMsg.read
            } : null,
            unreadCount,
            lastActivity: latestMsg ? latestMsg.createdAt : new Date(0)
        };
    });

    let conversations = await Promise.all(conversationsPromises);

    // Sort by latest message date (most recent first)
    conversations.sort((a, b) => new Date(b.lastActivity).getTime() - new Date(a.lastActivity).getTime());

    res.status(200).json({
        success: true,
        conversations
    });
});

/**
 * Get full message history between logged in user and target user
 */
exports.getMessages = asyncHandler(async (req, res, next) => {
    const currentUserId = req.user.id;
    const { otherUserId } = req.params;

    if (!otherUserId) {
        throw new AppError('Other user ID is required', 400);
    }

    // Mark all unread messages from other user as read
    await DirectMessage.updateMany(
        { sender: otherUserId, receiver: currentUserId, read: false },
        { $set: { read: true } }
    );

    const messages = await DirectMessage.find({
        $or: [
            { sender: currentUserId, receiver: otherUserId },
            { sender: otherUserId, receiver: currentUserId }
        ]
    })
    .populate('sender', 'name email role profile.avatar')
    .populate('receiver', 'name email role profile.avatar')
    .sort({ createdAt: 1 })
    .lean();

    res.status(200).json({
        success: true,
        count: messages.length,
        messages
    });
});

/**
 * Send a message (Text + Media Attachments)
 */
exports.sendMessage = asyncHandler(async (req, res, next) => {
    const currentUserId = req.user.id;
    const orgId = req.user.organizationId;
    const { receiverId, text, media } = req.body;

    if (!receiverId) {
        throw new AppError('Receiver ID is required', 400);
    }

    if (!text && (!media || media.length === 0)) {
        throw new AppError('Message content or media attachment is required', 400);
    }

    const newMessage = await DirectMessage.create({
        sender: currentUserId,
        receiver: receiverId,
        organizationId: orgId,
        text: text || '',
        media: media || [],
        read: false
    });

    const populatedMsg = await DirectMessage.findById(newMessage._id)
        .populate('sender', 'name email role profile.avatar')
        .populate('receiver', 'name email role profile.avatar')
        .lean();

    // Broadcast Socket.io event to receiver & sender rooms
    try {
        const io = req.app.get('io');
        if (io) {
            io.to(receiverId.toString()).emit('direct_message', populatedMsg);
            io.to(currentUserId.toString()).emit('direct_message', populatedMsg);
        }
    } catch (socketErr) {
        console.error('Socket broadcast error:', socketErr);
    }

    // Send push notification to receiver
    try {
        await notificationService.sendNotification({
            userId: receiverId,
            orgId,
            title: `New Message from ${req.user.name}`,
            message: text ? (text.length > 50 ? text.substring(0, 50) + '...' : text) : 'Sent a media file',
            type: 'CHAT_MESSAGE',
            link: '/messages'
        });
    } catch (notifErr) {
        console.error('Chat notification error:', notifErr);
    }

    res.status(201).json({
        success: true,
        message: 'Message sent successfully',
        data: populatedMsg
    });
});

/**
 * Mark all messages from specific user as read
 */
exports.markAsRead = asyncHandler(async (req, res, next) => {
    const currentUserId = req.user.id;
    const { otherUserId } = req.params;

    await DirectMessage.updateMany(
        { sender: otherUserId, receiver: currentUserId, read: false },
        { $set: { read: true } }
    );

    res.status(200).json({
        success: true,
        message: 'Messages marked as read'
    });
});
