const assetMappingTemplateService = require('../services/assetMappingTemplateService');
const CompanySettings = require('../models/CompanySettings');
const asyncHandler = require('../utils/asyncHandler');
const mongoose = require('mongoose');

/**
 * Helper to resolve tenant ID.
 */
const resolveTenantId = async (req) => {
    if (req.headers['x-tenant-id']) {
        return req.headers['x-tenant-id'];
    }
    if (req.query.tenantId) {
        return req.query.tenantId;
    }
    const settings = await CompanySettings.findOne().lean();
    if (settings) {
        return settings._id.toString();
    }
    return new mongoose.Types.ObjectId().toString();
};

exports.createTemplate = asyncHandler(async (req, res, next) => {
    const tenantId = await resolveTenantId(req);
    const template = await assetMappingTemplateService.createTemplate(req.body, tenantId, req.user.id);
    
    res.status(201).json({
        success: true,
        message: 'Mapping template created successfully',
        data: template
    });
});

exports.listTemplates = asyncHandler(async (req, res, next) => {
    const tenantId = await resolveTenantId(req);
    const templates = await assetMappingTemplateService.listTemplates(tenantId);
    
    res.status(200).json({
        success: true,
        data: templates
    });
});

exports.getTemplateById = asyncHandler(async (req, res, next) => {
    const tenantId = await resolveTenantId(req);
    const template = await assetMappingTemplateService.getTemplateById(req.params.id, tenantId);
    
    res.status(200).json({
        success: true,
        data: template
    });
});

exports.updateTemplate = asyncHandler(async (req, res, next) => {
    const tenantId = await resolveTenantId(req);
    const template = await assetMappingTemplateService.updateTemplate(req.params.id, req.body, tenantId);
    
    res.status(200).json({
        success: true,
        message: 'Mapping template updated successfully',
        data: template
    });
});

exports.deleteTemplate = asyncHandler(async (req, res, next) => {
    const tenantId = await resolveTenantId(req);
    await assetMappingTemplateService.deleteTemplate(req.params.id, tenantId);
    
    res.status(200).json({
        success: true,
        message: 'Mapping template deleted successfully'
    });
});
