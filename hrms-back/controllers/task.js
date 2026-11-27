const taskService = require('../services/taskService');
const asyncHandler = require('../utils/asyncHandler');

exports.getTasksByProject = asyncHandler(async (req, res, next) => {
    const tasks = await taskService.getTasksByProject(req.params.projectId);
    
    res.status(200).json({
        success: true,
        count: tasks.length,
        tasks
    });
});

exports.createTask = asyncHandler(async (req, res, next) => {
    const task = await taskService.createTask(
        req.params.projectId, 
        req.user.id, 
        req.body
    );
    
    // Notify the assignee
    if (task.assignee) {
        const notificationService = require('../services/notificationService');
        await notificationService.sendNotification({
            userId: task.assignee,
            orgId: req.user.organizationId,
            title: 'New Task Assigned',
            message: `You have been assigned a new task: ${task.title || 'Task'}`,
            type: 'TASK_ASSIGNED',
            link: `/projects/${req.params.projectId}`
        });
    }

    res.status(201).json({
        success: true,
        message: 'Task created successfully',
        task
    });
});

exports.moveTask = asyncHandler(async (req, res, next) => {
    const task = await taskService.moveTask(req.params.taskId, req.body);
    
    if (req.body.status && req.user) {
        try {
            const notificationService = require('../services/notificationService');
            const statusStr = req.body.status;
            let notifTitle = '';
            let notifMsg = '';

            if (statusStr === 'In Progress') {
                notifTitle = 'Task Accepted';
                notifMsg = `${req.user.name} accepted task "${task.title}" and started working on it.`;
            } else if (statusStr === 'Completed' || statusStr === 'Done') {
                notifTitle = 'Task Completed';
                notifMsg = `${req.user.name} marked task "${task.title}" as completed.`;
            }

            if (notifTitle && req.user.organizationId) {
                await notificationService.sendNotification({
                    orgId: req.user.organizationId,
                    title: notifTitle,
                    message: notifMsg,
                    type: 'TASK_STATUS_UPDATE',
                    link: `/projects/${task.project}`
                });
            }
        } catch (err) {
            console.error('Failed to send task status notification:', err);
        }
    }

    res.status(200).json({
        success: true,
        message: 'Task moved successfully',
        task
    });
});

exports.deleteTask = asyncHandler(async (req, res, next) => {
    await taskService.deleteTask(req.params.taskId);
    
    res.status(200).json({
        success: true,
        message: 'Task deleted successfully'
    });
});

exports.updateTask = asyncHandler(async (req, res, next) => {
    const task = await taskService.updateTask(req.params.taskId, req.body);
    
    if (req.body.status && req.user) {
        try {
            const notificationService = require('../services/notificationService');
            const statusStr = req.body.status;
            let notifTitle = '';
            let notifMsg = '';

            if (statusStr === 'In Progress') {
                notifTitle = 'Task Accepted';
                notifMsg = `${req.user.name} accepted task "${task.title}" and started working on it.`;
            } else if (statusStr === 'Completed' || statusStr === 'Done') {
                notifTitle = 'Task Completed';
                notifMsg = `${req.user.name} marked task "${task.title}" as completed.`;
            }

            if (notifTitle && req.user.organizationId) {
                await notificationService.sendNotification({
                    orgId: req.user.organizationId,
                    title: notifTitle,
                    message: notifMsg,
                    type: 'TASK_STATUS_UPDATE',
                    link: `/projects/${task.project}`
                });
            }
        } catch (err) {
            console.error('Failed to send task status notification:', err);
        }
    }

    res.status(200).json({
        success: true,
        message: 'Task updated successfully',
        task
    });
});