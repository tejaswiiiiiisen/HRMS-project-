const projectService = require('../services/projectService');
const asyncHandler = require('../utils/asyncHandler');

exports.createProject = asyncHandler(async (req, res, next) => {
    const project = await projectService.createProject(req.user.id, req.user.organizationId, req.body);
    res.status(201).json({ success: true, project });
});

exports.getProjects = asyncHandler(async (req, res, next) => {
    const projects = await projectService.getProjects(req.user.id, req.user.role, req.user.organizationId);
    res.status(200).json({ success: true, count: projects.length, projects });
});

exports.getProjectById = asyncHandler(async (req, res, next) => {
    const project = await projectService.getProjectById(req.params.id, req.user.id, req.user.role, req.user.organizationId);
    res.status(200).json({ success: true, project });
});

exports.updateProject = asyncHandler(async (req, res, next) => {
    const project = await projectService.updateProject(req.params.id, req.body, req.user.organizationId);
    res.status(200).json({ success: true, message: 'Project updated successfully', project });
});

exports.deleteProject = asyncHandler(async (req, res, next) => {
    await projectService.deleteProject(req.params.id, req.user.organizationId);
    res.status(200).json({ success: true, message: 'Project and all associated tasks successfully deleted' });
});