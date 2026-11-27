const fs = require('fs');
const path = require('path');
const Policy = require('../models/Policy');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');

// Title mapping for policy categories
const TITLE_MAP = {
    hr: 'HR Policy',
    admin: 'Admin Policy',
    it: 'IT Policy',
    company: 'Company Policy'
};

/**
 * Helper to safely delete a file from disk
 */
const deleteFile = (relativeFilePath) => {
    if (!relativeFilePath) return;
    try {
        const absolutePath = path.join(process.cwd(), relativeFilePath.replace(/^\//, ''));
        if (fs.existsSync(absolutePath)) {
            fs.unlinkSync(absolutePath);
            console.log(`Successfully deleted obsolete policy file: ${absolutePath}`);
        }
    } catch (err) {
        console.error(`Error deleting file at ${relativeFilePath}:`, err.message);
    }
};

/**
 * @desc    Get all policies
 * @route   GET /api/policies
 * @access  Private (All authenticated users)
 */
exports.getPolicies = asyncHandler(async (req, res, next) => {
    const policies = await Policy.find()
        .populate('uploadedBy', 'name email profile.avatar')
        .lean();

    res.status(200).json({
        success: true,
        data: policies
    });
});

/**
 * @desc    Upload or replace a policy document
 * @route   POST /api/policies
 * @access  Private (Admin for all, HR for HR policy only)
 */
exports.uploadPolicy = asyncHandler(async (req, res, next) => {
    const file = req.file;
    const category = req.body.category?.toLowerCase()?.trim();

    // 1. Validate file presence
    if (!file) {
        return next(new AppError('Policy file is required', 400));
    }

    // 2. Validate PDF file type
    if (file.mimetype !== 'application/pdf' && !file.originalname.toLowerCase().endsWith('.pdf')) {
        deleteFile(`/uploads/${file.filename}`);
        return next(new AppError('Only PDF files are allowed!', 400));
    }

    // 3. Validate category enum
    if (!category || !TITLE_MAP[category]) {
        deleteFile(`/uploads/${file.filename}`);
        return next(new AppError('Valid category (hr, admin, it, company) is required', 400));
    }

    // 4. Role-Based Access Control (RBAC) validation
    const userRole = req.user?.role?.toLowerCase();
    if (!userRole) {
        deleteFile(`/uploads/${file.filename}`);
        return next(new AppError('Authentication context missing', 401));
    }

    if (userRole === 'employee') {
        deleteFile(`/uploads/${file.filename}`);
        return next(new AppError('Access denied. Employees cannot upload policies.', 403));
    }

    if (userRole === 'hr' && category !== 'hr') {
        deleteFile(`/uploads/${file.filename}`);
        return next(new AppError('Access denied. HR users can only upload or update HR Policies.', 403));
    }

    // 5. Replace existing policy (Unlink old file)
    const existingPolicy = await Policy.findOne({ category });
    if (existingPolicy) {
        deleteFile(existingPolicy.filePath);
    }

    // 6. Save or Update policy metadata in Database
    const title = TITLE_MAP[category];
    const filePath = `/uploads/${file.filename}`;
    const fileName = file.originalname;
    const fileSize = file.size;
    const uploadedBy = req.user.id;

    const policy = await Policy.findOneAndUpdate(
        { category },
        {
            title,
            fileName,
            filePath,
            fileSize,
            uploadedBy
        },
        {
            upsert: true,
            returnDocument: 'after',
            setDefaultsOnInsert: true
        }
    );

    // Populate uploader details
    const populatedPolicy = await Policy.findById(policy._id)
        .populate('uploadedBy', 'name email profile.avatar');

    res.status(200).json({
        success: true,
        message: `${title} updated successfully`,
        data: populatedPolicy
    });
});
