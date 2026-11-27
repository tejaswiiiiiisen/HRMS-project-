const AssetStatus = require('../models/AssetStatus');
const Asset = require('../models/Asset');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// @desc    Get all asset statuses (paginated, searchable, filterable)
// @route   GET /api/asset-statuses
// @access  Private
exports.getStatuses = asyncHandler(async (req, res, next) => {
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
    const totalEntries = await AssetStatus.countDocuments(query);

    const records = await AssetStatus.find(query)
        .sort({ sequence: 1, name: 1 })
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

// @desc    Get single asset status
// @route   GET /api/asset-statuses/:id
// @access  Private
exports.getStatusById = asyncHandler(async (req, res, next) => {
    const status = await AssetStatus.findById(req.params.id).lean();

    if (!status) {
        return next(new AppError('Asset status not found', 404));
    }

    res.status(200).json({
        success: true,
        status
    });
});

// @desc    Create asset status
// @route   POST /api/asset-statuses
// @access  Private (Admin, HR)
exports.createStatus = asyncHandler(async (req, res, next) => {
    const { name, color, sequence, isDefault, isActive } = req.body;

    if (!name) {
        return next(new AppError('Status name is required', 400));
    }

    const normalizedName = name.trim();
    const existing = await AssetStatus.findOne({
        name: { $regex: new RegExp(`^${normalizedName}$`, 'i') }
    });

    if (existing) {
        return next(new AppError('An asset status with this name already exists', 400));
    }

    // If setting as default, remove default flag from other statuses
    if (isDefault) {
        await AssetStatus.updateMany({ isDefault: true }, { isDefault: false });
    }

    const status = await AssetStatus.create({
        name: normalizedName,
        color: color || '#3b82f6',
        sequence: Number(sequence) || 0,
        isDefault: !!isDefault,
        isActive: isActive !== false
    });

    res.status(201).json({
        success: true,
        message: 'Asset status created successfully',
        status
    });
});

// @desc    Update asset status
// @route   PUT /api/asset-statuses/:id
// @access  Private (Admin, HR)
exports.updateStatus = asyncHandler(async (req, res, next) => {
    const { name, color, sequence, isDefault, isActive } = req.body;

    const status = await AssetStatus.findById(req.params.id);
    if (!status) {
        return next(new AppError('Asset status not found', 404));
    }

    if (name) {
        const normalizedName = name.trim();
        const existing = await AssetStatus.findOne({
            name: { $regex: new RegExp(`^${normalizedName}$`, 'i') },
            _id: { $ne: status._id }
        });
        if (existing) {
            return next(new AppError('An asset status with this name already exists', 400));
        }
        status.name = normalizedName;
    }

    if (color !== undefined) {
        status.color = color;
    }

    if (sequence !== undefined) {
        status.sequence = Number(sequence);
    }

    if (isActive !== undefined) {
        // Cannot deactivate default status
        if (isActive === false && (isDefault || status.isDefault)) {
            return next(new AppError('Cannot deactivate the default status. Please mark another status as default first.', 400));
        }
        status.isActive = isActive;
    }

    if (isDefault !== undefined) {
        if (isDefault) {
            // Unset all other defaults
            await AssetStatus.updateMany({ isDefault: true, _id: { $ne: status._id } }, { isDefault: false });
            status.isDefault = true;
        } else if (status.isDefault) {
            // Unmarking default when it was default. Check if another default exists.
            const otherDefaultCount = await AssetStatus.countDocuments({ isDefault: true, _id: { $ne: status._id } });
            if (otherDefaultCount === 0) {
                return next(new AppError('At least one status must be marked as default.', 400));
            }
            status.isDefault = false;
        }
    }

    await status.save();

    res.status(200).json({
        success: true,
        message: 'Asset status updated successfully',
        status
    });
});

// @desc    Delete asset status
// @route   DELETE /api/asset-statuses/:id
// @access  Private (Admin, HR)
exports.deleteStatus = asyncHandler(async (req, res, next) => {
    const status = await AssetStatus.findById(req.params.id);
    if (!status) {
        return next(new AppError('Asset status not found', 404));
    }

    if (status.isDefault) {
        return next(new AppError('Cannot delete the default asset status. Please mark another status as default first.', 400));
    }

    // Check if status is used by any asset
    const assetInUse = await Asset.findOne({
        status: { $regex: new RegExp(`^${status.name}$`, 'i') }
    });

    if (assetInUse) {
        return next(new AppError('Cannot delete status because it is currently assigned to one or more assets.', 400));
    }

    await AssetStatus.findByIdAndDelete(status._id);

    res.status(200).json({
        success: true,
        message: 'Asset status deleted successfully'
    });
});
