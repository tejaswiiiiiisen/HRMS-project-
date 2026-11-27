// hrms-back/controllers/asset.js
const mongoose = require('mongoose');
const ExcelJS = require('exceljs');
const assetService = require('../services/assetService');
const assetImportValidationService = require('../services/assetImportValidationService');
const AssetImportHistory = require('../models/AssetImportHistory');
const asyncHandler = require('../utils/asyncHandler');

exports.getDashboardData = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const status = req.query.status || '';
    const search = req.query.search || '';
    const employeeId = req.query.employeeId || '';

    const data = await assetService.getDashboardData(req.user.id, req.user.role, page, limit, status, search, employeeId);
    
    res.status(200).json({
        success: true,
        ...data
    });
});

exports.createAsset = asyncHandler(async (req, res, next) => {
    const asset = await assetService.createAsset(req.body);
    
    res.status(201).json({
        success: true,
        message: 'Asset created successfully',
        asset
    });
});

exports.assignAsset = asyncHandler(async (req, res, next) => {
    const { employeeId } = req.body;
    
    // We pass req.user.id to track exactly WHICH admin authorized the assignment (Audit Trail)
    const asset = await assetService.assignAsset(req.params.id, employeeId, req.user.id, req.body);
    
    // Notify the assigned employee
    if (employeeId) {
        const notificationService = require('../services/notificationService');
        await notificationService.sendNotification({
            userId: employeeId,
            orgId: req.user.organizationId,
            title: 'New Asset Assigned',
            message: `An asset (${asset.name || 'Asset'}) has been assigned to you.`,
            type: 'ASSET_ASSIGNED',
            link: '/assets'
        });
    }

    res.status(200).json({
        success: true,
        message: 'Asset assigned successfully',
        asset
    });
});

// New endpoint to handle Returns, Maintenance, and Retirements
exports.updateStatus = asyncHandler(async (req, res, next) => {
    const { status } = req.body;
    const asset = await assetService.updateAssetStatus(req.params.id, status);
    
    res.status(200).json({
        success: true,
        message: `Asset status updated to ${status}`,
        asset
    });
});

exports.deleteAsset = asyncHandler(async (req, res, next) => {
    await assetService.deleteAsset(req.params.id);
    
    res.status(200).json({
        success: true,
        message: 'Asset deleted successfully'
    });
});

exports.uploadAssetsFile = asyncHandler(async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({
            status: 'fail',
            message: 'No file uploaded. Please select an Excel or CSV file.'
        });
    }

    // Call service to parse file and get a preview metadata
    const parsedData = await assetService.parseAssetFile(req.file.path, req.file.mimetype);

    res.status(200).json({
        success: true,
        message: 'File uploaded and analyzed successfully',
        data: parsedData
    });
});

exports.validateImport = asyncHandler(async (req, res, next) => {
    const { rows, mappings } = req.body;
    const tenantId = req.user.organizationId || null;

    const result = await assetImportValidationService.validateImportRows(rows, tenantId, mappings);

    res.status(200).json({
        success: true,
        message: 'Import validation completed',
        data: {
            totalRows: (rows && rows.length) || 0,
            validCount: result.validRows.length,
            invalidCount: result.invalidRows.length,
            errors: result.errors,
            warnings: result.warnings,
            validRows: result.validRows,
            invalidRows: result.invalidRows
        }
    });
});

exports.importAssets = asyncHandler(async (req, res, next) => {
    const { rows, mappings, fileName, failureCount } = req.body;
    const tenantId = req.user.organizationId || null;

    const result = await assetImportValidationService.bulkImportAssets(rows, tenantId, mappings);

    // Save to import history log
    try {
        let resolvedTenantId = tenantId;
        if (!resolvedTenantId) {
            const CompanySettings = require('../models/CompanySettings');
            const settings = await CompanySettings.findOne().lean();
            if (settings) {
                resolvedTenantId = settings._id.toString();
            } else {
                resolvedTenantId = new mongoose.Types.ObjectId().toString();
            }
        }

        await AssetImportHistory.create({
            tenantId: resolvedTenantId,
            fileName: fileName || 'unknown_spreadsheet.xlsx',
            userId: req.user.id,
            successCount: result.count,
            failureCount: failureCount || 0
        });
    } catch (err) {
        console.error("Failed to log import history:", err);
    }

    res.status(201).json({
        success: true,
        message: `Successfully imported ${result.count} assets in bulk.`,
        data: result
    });
});

exports.getImportHistory = asyncHandler(async (req, res, next) => {
    let tenantId = req.user.organizationId || null;
    if (!tenantId) {
        const CompanySettings = require('../models/CompanySettings');
        const settings = await CompanySettings.findOne().lean();
        if (settings) {
            tenantId = settings._id.toString();
        } else {
            tenantId = new mongoose.Types.ObjectId().toString();
        }
    }

    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const search = req.query.search || '';
    const startDate = req.query.startDate;
    const endDate = req.query.endDate;

    const query = { tenantId };

    if (search) {
        query.fileName = { $regex: new RegExp(search.trim(), 'i') };
    }

    if (startDate || endDate) {
        query.date = {};
        if (startDate) {
            query.date.$gte = new Date(startDate);
        }
        if (endDate) {
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            query.date.$lte = end;
        }
    }

    const skip = (page - 1) * limit;
    const totalEntries = await AssetImportHistory.countDocuments(query);

    const records = await AssetImportHistory.find(query)
        .populate('userId', 'name email')
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    res.status(200).json({
        success: true,
        data: records,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalEntries / limit),
            totalEntries,
            entriesPerPage: limit
        }
    });
});

exports.exportImportErrors = asyncHandler(async (req, res, next) => {
    const { errors, format } = req.body;

    if (!errors || !Array.isArray(errors) || errors.length === 0) {
        return res.status(400).json({
            status: 'fail',
            message: 'No errors provided for export.'
        });
    }

    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Validation Errors');

    // Define columns
    worksheet.columns = [
        { header: 'Row Number', key: 'row', width: 15 },
        { header: 'Error Type (Field)', key: 'field', width: 25 },
        { header: 'Error Message', key: 'message', width: 60 }
    ];

    // Style the header row
    const headerRow = worksheet.getRow(1);
    headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    headerRow.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFDC2626' } // Crimson fill
    };

    // Add row details
    errors.forEach(err => {
        worksheet.addRow({
            row: err.row,
            field: err.field || 'General',
            message: err.message
        });
    });

    if (format === 'csv') {
        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', 'attachment; filename="import_errors.csv"');
        await workbook.csv.write(res);
    } else {
        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', 'attachment; filename="import_errors.xlsx"');
        await workbook.xlsx.write(res);
    }
});

exports.downloadImportTemplate = asyncHandler(async (req, res, next) => {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Asset Import Template');

    worksheet.columns = [
        { header: 'Asset Tag', key: 'assetTag', width: 15 },
        { header: 'Device Name', key: 'name', width: 20 },
        { header: 'Category', key: 'category', width: 15 },
        { header: 'Assigned To', key: 'assignedTo', width: 25 },
        { header: 'Assigned Date', key: 'assignedDate', width: 15 },
        { header: 'Status', key: 'status', width: 12 }
    ];

    worksheet.addRow({
        assetTag: 'AST-1001',
        name: 'MacBook Pro 16',
        category: 'Laptop',
        assignedTo: 'john.doe@example.com',
        assignedDate: '2026-06-10',
        status: 'Assigned'
    });

    worksheet.addRow({
        assetTag: 'AST-1002',
        name: 'UltraSharp 27 Monitor',
        category: 'Monitor',
        assignedTo: '',
        assignedDate: '',
        status: 'Available'
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=Asset_Import_Template.xlsx');

    await workbook.xlsx.write(res);
    res.end();
});