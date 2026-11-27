const ProjectMessage = require('../models/ProjectMessage');
const Project = require('../models/Project');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const notificationService = require('../services/notificationService');

/**
 * Get all project/task group discussion messages
 */
exports.getProjectMessages = asyncHandler(async (req, res, next) => {
    const { projectId } = req.params;
    const { taskId } = req.query;

    if (!projectId) {
        throw new AppError('Project ID is required', 400);
    }

    const query = { project: projectId };
    if (taskId) {
        query.task = taskId;
    }

    const messages = await ProjectMessage.find(query)
        .populate('sender', 'name email role profile.avatar')
        .sort({ createdAt: 1 })
        .lean();

    res.status(200).json({
        success: true,
        count: messages.length,
        messages
    });
});

/**
 * Send a project/task group discussion message (Text + Media Attachments)
 */
exports.sendProjectMessage = asyncHandler(async (req, res, next) => {
    const currentUserId = req.user.id;
    const orgId = req.user.organizationId;
    const { projectId, taskId, text, media } = req.body;

    if (!projectId) {
        throw new AppError('Project ID is required', 400);
    }

    if (!text && (!media || media.length === 0)) {
        throw new AppError('Message content or media attachment is required', 400);
    }

    const newMessage = await ProjectMessage.create({
        project: projectId,
        task: taskId || null,
        sender: currentUserId,
        organizationId: orgId,
        text: text || '',
        media: media || []
    });

    const populatedMsg = await ProjectMessage.findById(newMessage._id)
        .populate('sender', 'name email role profile.avatar')
        .lean();

    // Broadcast Socket.io event to project room & org room
    try {
        const io = req.app.get('io');
        if (io) {
            io.to(`project_${projectId}`).emit('project_group_message', populatedMsg);
            io.to(orgId ? orgId.toString() : '').emit('project_group_message', populatedMsg);
        }
    } catch (socketErr) {
        console.error('Socket group broadcast error:', socketErr);
    }

    // Notify project team members & manager
    try {
        const project = await Project.findById(projectId).lean();
        if (project) {
            const recipientIds = new Set();
            if (project.manager) recipientIds.add(project.manager.toString());
            if (Array.isArray(project.teamMembers)) {
                project.teamMembers.forEach(m => recipientIds.add(m.toString()));
            }
            recipientIds.delete(currentUserId.toString());

            for (const recipientId of recipientIds) {
                await notificationService.sendNotification({
                    userId: recipientId,
                    orgId,
                    title: `Group Discussion: ${req.user.name}`,
                    message: text ? (text.length > 50 ? text.substring(0, 50) + '...' : text) : 'Sent a media file in project chat',
                    type: 'CHAT_MESSAGE',
                    link: `/projects/${projectId}`
                });
            }
        }
    } catch (notifErr) {
        console.error('Group chat notification error:', notifErr);
    }

    res.status(201).json({
        success: true,
        message: 'Group message sent successfully',
        data: populatedMsg
    });
});
