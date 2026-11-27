const AssetCategory = require('../models/AssetCategory');
const Asset = require('../models/Asset');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all asset categories (paginated, searchable, filterable)
// @route   GET /api/asset-categories
// @access  Private
exports.getCategories = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || '';
    const isActive = req.query.isActive;

    const query = {};

    if (isActive !== undefined) {
        query.isActive = isActive === 'true';
    }

    if (search) {
        query.name = { $regex: search.trim(), $options: 'i' };
    }

    const skip = (page - 1) * limit;
    const totalEntries = await AssetCategory.countDocuments(query);

    const records = await AssetCategory.find(query)
        .populate('createdBy', 'name email')
        .sort({ name: 1 })
        .skip(skip)
        .limit(limit)
        .lean();

    res.status(200).json({
        success: true,
        records,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalEntries / limit) || 1,
            totalEntries,
            entriesPerPage: limit
        }
    });
});

// @desc    Get single asset category
// @route   GET /api/asset-categories/:id
// @access  Private
exports.getCategoryById = asyncHandler(async (req, res, next) => {
    const category = await AssetCategory.findById(req.params.id)
        .populate('createdBy', 'name email')
        .lean();

    if (!category) {
        return next(new AppError('Asset category not found', 404));
    }

    res.status(200).json({
        success: true,
        category
    });
});

// @desc    Create asset category
// @route   POST /api/asset-categories
// @access  Private (Admin, HR)
exports.createCategory = asyncHandler(async (req, res, next) => {
    const { name, description, isActive } = req.body;

    if (!name) {
        return next(new AppError('Category name is required', 400));
    }

    const normalizedName = name.trim();
    const existing = await AssetCategory.findOne({ 
        name: { $regex: new RegExp(`^${normalizedName}$`, 'i') } 
    });

    if (existing) {
        return next(new AppError('An asset category with this name already exists', 400));
    }

    const category = await AssetCategory.create({
        name: normalizedName,
        description,
        isActive: isActive !== false,
        createdBy: req.user.id
    });

    res.status(201).json({
        success: true,
        message: 'Asset category created successfully',
        category
    });
});

// @desc    Update asset category
// @route   PUT /api/asset-categories/:id
// @access  Private (Admin, HR)
exports.updateCategory = asyncHandler(async (req, res, next) => {
    const { name, description, isActive } = req.body;

    const category = await AssetCategory.findById(req.params.id);
    if (!category) {
        return next(new AppError('Asset category not found', 404));
    }

    if (name) {
        const normalizedName = name.trim();
        const existing = await AssetCategory.findOne({
            name: { $regex: new RegExp(`^${normalizedName}$`, 'i') },
            _id: { $ne: category._id }
        });
        if (existing) {
            return next(new AppError('An asset category with this name already exists', 400));
        }
        category.name = normalizedName;
    }

    if (description !== undefined) {
        category.description = description;
    }

    if (isActive !== undefined) {
        category.isActive = isActive;
    }

    await category.save();

    res.status(200).json({
        success: true,
        message: 'Asset category updated successfully',
        category
    });
});

// @desc    Delete asset category
// @route   DELETE /api/asset-categories/:id
// @access  Private (Admin, HR)
exports.deleteCategory = asyncHandler(async (req, res, next) => {
    const category = await AssetCategory.findById(req.params.id);
    if (!category) {
        return next(new AppError('Asset category not found', 404));
    }

    // Check if category is used by any asset
    const assetInUse = await Asset.findOne({ 
        category: { $regex: new RegExp(`^${category.name}$`, 'i') } 
    });

    if (assetInUse) {
        return next(new AppError('Cannot delete category because it is currently assigned to one or more assets.', 400));
    }

    await AssetCategory.findByIdAndDelete(category._id);

    res.status(200).json({
        success: true,
        message: 'Asset category deleted successfully'
    });
});
