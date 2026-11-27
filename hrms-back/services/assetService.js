const Asset = require('../models/Asset');
const AppError = require('../utils/AppError');

exports.getDashboardData = async (userId, role, page = 1, limit = 10, status = '', search = '', employeeId = '') => {
    const isAdminOrHR = ['admin', 'hr', 'superadmin'].includes(role.toLowerCase());

    // RBAC: Standard users only see their own assets.
    const query = isAdminOrHR ? (employeeId ? { assignee: employeeId } : {}) : { 'assignee': userId };

    // Apply status filter if provided
    if (status) {
        if (status.toLowerCase() === 'maintenance' || status.toLowerCase() === 'in maintenance') {
            query.status = 'In Maintenance';
        } else {
            // Support exact matching for standard and custom statuses
            query.status = status;
        }
    }
    


    // Apply search filter if provided
    if (search) {
        const searchRegex = new RegExp(search.trim(), 'i');
        const orConditions = [
            { assetTag: searchRegex },
            { name: searchRegex },
            { category: searchRegex }
        ];

        if (isAdminOrHR) {
            // Search assignee by finding matching User documents first (Admins/HR only)
            const User = require('../models/User');
            const matchingUsers = await User.find({ name: searchRegex }).select('_id').lean();
            const matchingUserIds = matchingUsers.map(u => u._id);
            if (matchingUserIds.length > 0) {
                orConditions.push({ assignee: { $in: matchingUserIds } });
            }
        }

        // Cleanly AND the OR search conditions for all roles to preserve scope filters (assignee/status)
        query.$and = query.$and || [];
        query.$and.push({ $or: orConditions });
    }

    let stats = null;

    if (isAdminOrHR) {
        // Compute stats over all assets to be accurate for dashboard counters
        const allRecordsForStats = await Asset.find({}).select('status').lean();
        stats = { total: allRecordsForStats.length, assigned: 0, available: 0, maintenance: 0, retired: 0 };
        allRecordsForStats.forEach(ast => {
            const statusVal = ast.status;
            if (statusVal === 'Assigned') stats.assigned++;
            if (statusVal === 'Available') stats.available++;
            if (statusVal === 'In Maintenance') stats.maintenance++;
            if (statusVal === 'Retired') stats.retired++;
        });
    }

    // Log final query for diagnostics
    console.log('🔍 Constructed Final Asset MongoDB Query:', JSON.stringify(query));

    const skip = (page - 1) * limit;
    const totalEntries = await Asset.countDocuments(query);

    const records = await Asset.find(query)
        .populate('assignee', 'name employeeId')
        .populate('assignedBy', 'name email')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    return {
        stats,
        records,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalEntries / limit),
            totalEntries,
            entriesPerPage: limit
        }
    };
};

exports.createAsset = async (payload) => {
    const { assetTag, name, category, serialNumber, manufacturer, model, cost, condition } = payload;

    if (!assetTag || !name || !category || !serialNumber) {
        throw new AppError('Asset Tag, Name, Category, and Serial Number are required', 400);
    }

    const safeAssetTag = assetTag.trim().toUpperCase();
    const existingAsset = await Asset.findOne({ assetTag: safeAssetTag });
    if (existingAsset) {
        throw new AppError('An asset with this Asset Tag already exists.', 400);
    }

    // Mapping flat payload to strict nested schema from models.json
    const newAsset = await Asset.create({
        assetTag: safeAssetTag,
        name,
        category,
        serialNumber,
        manufacturer,
        model,
        cost,
        status: 'Available', // State Machine initialization
        condition: condition || 'New'
    });

    return newAsset;
};

exports.assignAsset = async (assetId, employeeId, adminId, payload) => {
    const { assignmentDate, expectedReturnDate } = payload;

    // 1. Fetch the document using findById (NOT update) to access Mongoose hooks
    const asset = await Asset.findById(assetId);
    if (!asset) throw new AppError('Asset not found', 404);

    // 2. State Machine Enforcement
    if (asset.status !== 'Available') {
        throw new AppError(`Cannot assign asset. Current status is: ${asset.status}`, 400);
    }

    // 3. Mutate the document
    asset.assignee = employeeId;
    asset.assignedBy = adminId;
    asset.assignedDate = assignmentDate ? new Date(assignmentDate) : new Date();
    asset.expectedReturnDate = expectedReturnDate ? new Date(expectedReturnDate) : undefined;
    asset.status = 'Assigned';

    // 4. Save to trigger hooks and validation
    await asset.save();

    return await asset.populate('assignee', 'name employeeId');
};

exports.updateAssetStatus = async (assetId, newStatus) => {
    const asset = await Asset.findById(assetId);
    if (!asset) throw new AppError('Asset not found', 404);

    // If the status is changed to Available or Retired, your models.json 
    // says a pre-save hook will automatically wipe the assignee data.
    asset.status = newStatus;
    if (['Available', 'In Maintenance', 'Retired', 'Lost/Stolen'].includes(newStatus)) {
        asset.assignee = null;
        asset.assignedBy = null;
        asset.assignedDate = null;
        asset.expectedReturnDate = null;
    }
    await asset.save();
    return asset;
};

exports.deleteAsset = async (assetId) => {
    const asset = await Asset.findById(assetId);
    if (!asset) throw new AppError('Asset not found', 404);
    await Asset.findByIdAndDelete(assetId);
};

exports.parseAssetFile = async (filePath, mimetype) => {
    const ExcelJS = require('exceljs');
    const fs = require('fs');
    const path = require('path');
    const ext = path.extname(filePath).toLowerCase();
    const workbook = new ExcelJS.Workbook();
    
    try {
        if (ext === '.csv') {
            await workbook.csv.readFile(filePath);
        } else if (ext === '.xlsx') {
            await workbook.xlsx.readFile(filePath);
        } else if (ext === '.xls') {
            throw new AppError('Legacy Excel format (.xls) is not supported. Please save the file as Excel Workbook (.xlsx) or CSV (.csv).', 400);
        } else {
            throw new AppError('Unsupported file format. Only .xlsx, .xls, and .csv are allowed.', 400);
        }
        
        const worksheet = workbook.getWorksheet(1) || workbook.worksheets[0];
        if (!worksheet) {
            throw new AppError('The uploaded file is empty or has no readable worksheets.', 400);
        }

        const headers = [];
        const preview = [];
        let totalRows = 0;

        const headerRow = worksheet.getRow(1);
        headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
            headers.push(cell.text ? cell.text.trim() : `Column ${colNumber}`);
        });

        if (headers.length === 0) {
            throw new AppError('No headers found in the first row of the sheet.', 400);
        }

        const rows = [];
        worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
            if (rowNumber === 1) return;
            totalRows++;

            const rowData = {};
            headers.forEach((header, index) => {
                const cell = row.getCell(index + 1);
                let val = cell.value;
                if (val && typeof val === 'object') {
                    if (val.result !== undefined) {
                        val = val.result;
                    } else if (val.richText) {
                        val = val.richText.map(t => t.text).join('');
                    } else if (val instanceof Date) {
                        val = val.toISOString();
                    }
                }
                rowData[header] = val !== null && val !== undefined ? val.toString() : '';
            });
            rows.push(rowData);
            if (preview.length < 3) {
                preview.push(rowData);
            }
        });

        try {
            fs.unlinkSync(filePath);
        } catch (err) {
            console.error('Failed to delete temporary import file:', err.message);
        }

        return {
            headers,
            totalRows,
            preview,
            rows
        };
    } catch (error) {
        try {
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        } catch (err) {
            // ignore
        }
        
        if (error.statusCode) throw error;
        throw new AppError(`Failed to parse file: ${error.message}`, 400);
    }
};