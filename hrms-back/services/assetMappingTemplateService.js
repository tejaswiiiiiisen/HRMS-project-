const AssetMappingTemplate = require('../models/AssetMappingTemplate');
const AppError = require('../utils/AppError');

/**
 * Creates a new mapping template.
 */
exports.createTemplate = async (payload, tenantId, userId) => {
    const { name, description, mappings } = payload;

    if (!name || !name.trim()) {
        throw new AppError('Template name is required', 400);
    }
    if (!mappings || typeof mappings !== 'object' || Object.keys(mappings).length === 0) {
        throw new AppError('Mappings object cannot be empty', 400);
    }

    const cleanName = name.trim();

    // Check duplicate name within the same tenant
    const existing = await AssetMappingTemplate.findOne({
        tenantId,
        name: { $regex: new RegExp(`^${cleanName}$`, 'i') }
    });
    if (existing) {
        throw new AppError(`A mapping template with the name "${cleanName}" already exists for this tenant.`, 400);
    }

    const newTemplate = await AssetMappingTemplate.create({
        tenantId,
        name: cleanName,
        description: description || '',
        mappings,
        createdBy: userId
    });

    return newTemplate;
};

/**
 * Lists all mapping templates for a tenant.
 */
exports.listTemplates = async (tenantId) => {
    const records = await AssetMappingTemplate.find({ tenantId })
        .sort({ name: 1 })
        .lean();

    return records;
};

/**
 * Gets a specific template by ID, verifying tenant scope.
 */
exports.getTemplateById = async (id, tenantId) => {
    const template = await AssetMappingTemplate.findOne({ _id: id, tenantId }).lean();
    if (!template) {
        throw new AppError('Mapping template not found or access denied', 404);
    }
    return template;
};

/**
 * Updates a specific template, verifying tenant scope and unique name.
 */
exports.updateTemplate = async (id, payload, tenantId) => {
    const { name, description, mappings } = payload;

    const template = await AssetMappingTemplate.findOne({ _id: id, tenantId });
    if (!template) {
        throw new AppError('Mapping template not found or access denied', 404);
    }

    if (name !== undefined) {
        if (!name || !name.trim()) {
            throw new AppError('Template name cannot be empty', 400);
        }
        
        const cleanName = name.trim();
        // Check duplicate name only if changing name
        if (cleanName.toLowerCase() !== template.name.toLowerCase()) {
            const existing = await AssetMappingTemplate.findOne({ 
                tenantId, 
                name: { $regex: new RegExp(`^${cleanName}$`, 'i') },
                _id: { $ne: id }
            });
            if (existing) {
                throw new AppError(`A mapping template with the name "${cleanName}" already exists for this tenant.`, 400);
            }
        }
        template.name = cleanName;
    }

    if (description !== undefined) {
        template.description = description || '';
    }

    if (mappings !== undefined) {
        if (!mappings || typeof mappings !== 'object' || Object.keys(mappings).length === 0) {
            throw new AppError('Mappings object cannot be empty', 400);
        }
        template.mappings = mappings;
    }

    await template.save();
    return template;
};

/**
 * Deletes a mapping template, verifying tenant scope.
 */
exports.deleteTemplate = async (id, tenantId) => {
    const result = await AssetMappingTemplate.findOneAndDelete({ _id: id, tenantId });
    if (!result) {
        throw new AppError('Mapping template not found or access denied', 404);
    }
};
