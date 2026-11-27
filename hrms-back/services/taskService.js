const Task = require('../models/Task');
const AppError = require('../utils/AppError');
const mongoose = require('mongoose');

/**
 * Fetches all tasks for a specific project, heavily optimized for the Kanban UI.
 */
exports.getTasksByProject = async (projectId) => {
    return await Task.find({ project: projectId })
        .populate('assignee', 'name email')
        .populate('createdBy', 'name')
        // Sort by status, then strictly by vertical position for the UI renderer
        .sort({ status: 1, position: 1 })
        .lean();
};

/**
 * Creates a new task safely mapped to the nested Kanban schema.
 */
exports.createTask = async (projectId, userId, payload) => {
    const { title, description, priority, tags, dueDate, assignee, attachments } = payload;

    if (!title) {
        throw new AppError('Task title is required', 400);
    }

    // Mathematical Positioning: Find the current bottom-most task in the 'Todo' column
    const bottomTask = await Task.findOne({ 
        project: projectId, 
        status: 'To Do' 
    }).sort({ position: -1 }).lean();

    // If a task exists, add 1024 to its position (leaves mathematical gaps for future insertions). 
    // Otherwise, start at 1024.
    const newPosition = bottomTask ? (bottomTask.position + 1024) : 1024;

    const newTask = await Task.create({
        project: projectId,
        title,
        description: description || '',
        status: 'To Do',
        position: newPosition,
        priority: priority || 'Medium',
        tags: tags || [],
        dueDate: dueDate ? new Date(dueDate) : undefined,
        assignee: assignee || null,
        attachments: attachments || [],
        createdBy: userId
    });

    return await newTask.populate('assignee', 'name email');
};

/**
 * The Drag-and-Drop Engine. Updates Status AND Vertical Position.
 */
exports.moveTask = async (taskId, payload) => {
    if (!taskId || !mongoose.Types.ObjectId.isValid(taskId)) {
        throw new AppError(`Invalid Task ID provided: ${taskId}`, 400);
    }
    const { status, position } = payload;

    const task = await Task.findById(taskId);
    if (!task) throw new AppError('Task not found', 404);

    let mappedStatus = status;
    if (status === 'Completed') mappedStatus = 'Done';
    if (status === 'Blocked') mappedStatus = 'In Review';

    const validStatuses = ['To Do', 'In Progress', 'In Review', 'Done'];
    if (mappedStatus && validStatuses.includes(mappedStatus)) {
        task.status = mappedStatus;
    }
    
    // Critical for UI state persistence!
    if (position !== undefined) task.position = position;

    await task.save();

    return await task.populate('assignee', 'name email');
};

/**
 * Deletes a single task by its database ID.
 */
exports.deleteTask = async (taskId) => {
    const task = await Task.findById(taskId);
    if (!task) throw new AppError('Task not found', 404);
    await task.deleteOne();
    return true;
};

/**
 * Updates any of the general properties of a task.
 */
exports.updateTask = async (taskId, payload) => {
    const { title, description, priority, tags, dueDate, assignee, attachments } = payload;
    const task = await Task.findById(taskId);
    if (!task) throw new AppError('Task not found', 404);

    if (title !== undefined) task.title = title;
    if (description !== undefined) task.description = description;
    if (priority !== undefined) task.priority = priority;
    if (tags !== undefined) task.tags = tags;
    if (dueDate !== undefined) task.dueDate = dueDate ? new Date(dueDate) : undefined;
    if (assignee !== undefined) task.assignee = assignee || null;
    if (attachments !== undefined) task.attachments = attachments;

    await task.save();
    return await task.populate('assignee', 'name email');
};