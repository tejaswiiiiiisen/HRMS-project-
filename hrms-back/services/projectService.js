const Project = require('../models/Project');
const Task = require('../models/Task');
const AppError = require('../utils/AppError');

/**
 * Creates a project, strictly mapping the payload.
 */
exports.createProject = async (userId, organizationId, payload) => {
    const { name, projectCode, description, status, targetEndDate, dueDate, endDate, manager, teamMembers } = payload;

    if (!name) {
        throw new AppError('Project name is required', 400);
    }

    const finalEndDate = targetEndDate || dueDate || endDate || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    const project = await Project.create({
        organizationId,
        name,
        projectCode,
        description: description || '',
        status: status || 'Planning',
        targetEndDate: finalEndDate, 
        manager: manager || userId, // Auto-assign the creator as manager if none provided
        teamMembers: teamMembers || [],
        createdBy: userId // Schema required Audit Trail
    });

    return project;
};

/**
 * Fetches projects based on RBAC visibility rules.
 */
exports.getProjects = async (userId, role, organizationId) => {
    const isAdminOrHR = ['admin', 'hr', 'superadmin'].includes(role.toLowerCase());
    
    // Admins/HR see all in their organization. Managers/Employees only see projects they are part of in their organization.
    const query = { organizationId };

    if (!isAdminOrHR) {
        query.$or = [ { manager: userId }, { teamMembers: userId } ];
    }

    return await Project.find(query)
        .populate('manager', 'name profile.avatar')
        .populate('teamMembers', 'name profile.avatar')
        .sort({ createdAt: -1 })
        .lean();
};

/**
 * Fetches a single project, dynamically populating its virtual tasks.
 */
exports.getProjectById = async (projectId, userId, role, organizationId) => {
    // Populate the relational arrays AND the Mongoose Virtual ('tasks')
    const project = await Project.findById(projectId)
        .populate('manager', 'name email profile.department')
        .populate('teamMembers', 'name email profile.avatar')
        .lean();

    if (!project) throw new AppError('Project not found', 404);

    // Multi-tenant check
    if (project.organizationId && organizationId && project.organizationId.toString() !== organizationId.toString()) {
        throw new AppError('Unauthorized: Access Denied', 403);
    }

    // Security Verification: If not Admin/HR, ensure they belong to the project
    const isAdminOrHR = ['admin', 'hr', 'superadmin'].includes(role.toLowerCase());
    if (!isAdminOrHR) {
        const managerId = project.manager._id ? project.manager._id.toString() : project.manager.toString();
        const isManager = managerId === userId.toString();
        const isMember = project.teamMembers.some(member => {
            const mId = member._id ? member._id.toString() : member.toString();
            return mId === userId.toString();
        });
        
        if (!isManager && !isMember) {
            throw new AppError('Unauthorized: You do not have access to this project', 403);
        }
    }

    return project;
};

/**
 * Updates project details, handling auto-completion logic.
 */
exports.updateProject = async (projectId, payload, organizationId) => {
    const project = await Project.findById(projectId);
    if (!project) throw new AppError('Project not found', 404);

    // Multi-tenant check
    if (project.organizationId && organizationId && project.organizationId.toString() !== organizationId.toString()) {
        throw new AppError('Unauthorized: Access Denied', 403);
    }

    // Map safe update fields
    const updatableFields = ['name', 'description', 'status', 'progress', 'startDate', 'endDate', 'targetEndDate', 'manager', 'teamMembers'];
    updatableFields.forEach(field => {
        if (payload[field] !== undefined) {
            project[field] = payload[field];
        }
    });

    if (payload.dueDate && !payload.targetEndDate) {
        project.targetEndDate = payload.dueDate;
    }

    // Business Logic: Auto-complete
    if (project.progress === 100) {
        project.status = 'Completed';
    }

    await project.save();
    return await project.populate('manager', 'name profile.avatar');
};

/**
 * Safely deletes a project AND executes a cascading delete on all orphaned tasks.
 */
exports.deleteProject = async (projectId, organizationId) => {
    const project = await Project.findById(projectId);
    if (!project) throw new AppError('Project not found', 404);

    // Multi-tenant check
    if (project.organizationId && organizationId && project.organizationId.toString() !== organizationId.toString()) {
        throw new AppError('Unauthorized: Access Denied', 403);
    }

    // 1. Cascading Delete: Annihilate all tasks bound to this project
    await Task.deleteMany({ 'core.project': projectId });

    // 2. Delete the project itself
    await project.deleteOne();

    return true;
};