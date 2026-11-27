const mongoose = require('mongoose');
const Asset = require('../models/Asset');
const AssetCategory = require('../models/AssetCategory');
const AssetStatus = require('../models/AssetStatus');
const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Validates a batch of parsed spreadsheet rows before saving them as assets.
 * Performs bulk lookups for performance efficiency.
 * @param {Array<Object>} rows - Raw data rows parsed from the spreadsheet.
 * @param {string} tenantId - The active tenant settings ID.
 * @param {Object} mappings - Key-value pair mapping HRMS field keys to Excel header strings.
 * @returns {Promise<Object>} Object containing validRows, invalidRows, and validation errors.
 */
exports.validateImportRows = async (rows, tenantId, mappings) => {
    if (!rows || !Array.isArray(rows)) {
        throw new AppError('Invalid rows input. Must be an array of objects.', 400);
    }
    if (!mappings || typeof mappings !== 'object') {
        throw new AppError('Invalid column mappings provided.', 400);
    }

    const errors = [];
    const warnings = [];
    const validRows = [];
    const invalidRows = [];

    // Helper to get trimmed string values from Excel headers mapping
    const getMappedValue = (row, fieldKey) => {
        const excelHeader = mappings[fieldKey];
        if (!excelHeader) return '';
        const val = row[excelHeader];
        return val !== undefined && val !== null ? val.toString().trim() : '';
    };

    // 1. Gather all unique Asset Tags and Serial Numbers in the upload file for bulk database queries
    const fileAssetTags = [];
    const fileSerialNumbers = [];
    
    rows.forEach((row) => {
        const tag = getMappedValue(row, 'assetTag');
        const serial = getMappedValue(row, 'serialNumber');
        if (tag) fileAssetTags.push(tag.toUpperCase());
        if (serial) fileSerialNumbers.push(serial.toUpperCase());
    });

    // 2. Perform bulk database lookups for existing assets
    const existingAssets = await Asset.find({
        $or: [
            { assetTag: { $in: fileAssetTags } },
            { serialNumber: { $in: fileSerialNumbers } }
        ]
    }).lean();

    const dbAssetTags = new Set(existingAssets.map(a => a.assetTag.toUpperCase()));
    const dbSerialNumbers = new Set(
        existingAssets.filter(a => a.serialNumber).map(a => a.serialNumber.toUpperCase())
    );

    // 3. Fetch active Category and Status sets to validate existence (these are global)
    const categoryQuery = { isActive: true };
    const activeCategories = await AssetCategory.find(categoryQuery).select('name').lean();
    const validCategoryNames = new Set(activeCategories.map(c => c.name.toLowerCase()));

    const statusQuery = { isActive: true };
    const activeStatuses = await AssetStatus.find(statusQuery).select('name').lean();
    const validStatusNames = new Set(activeStatuses.map(s => s.name.toLowerCase()));

    // 3.5 Gather all assignedTo values for bulk user lookups
    const fileAssignedTo = [];
    rows.forEach((row) => {
        const assignedTo = getMappedValue(row, 'assignedTo');
        if (assignedTo) fileAssignedTo.push(assignedTo);
    });

    const userLookup = new Map();
    if (fileAssignedTo.length > 0) {
        const fileAssignedToLCase = fileAssignedTo.map(v => v.toLowerCase());
        const queryOr = [
            { email: { $in: fileAssignedToLCase } },
            { employeeId: { $in: fileAssignedTo } },
            { name: { $in: fileAssignedTo } }
        ];
        const userQuery = { $or: queryOr };
        if (tenantId) {
            userQuery.organizationId = tenantId;
        }
        const matchedUsers = await User.find(userQuery).lean();
        matchedUsers.forEach((u) => {
            if (u.email) userLookup.set(u.email.toLowerCase(), u._id);
            if (u.employeeId) userLookup.set(u.employeeId.toLowerCase(), u._id);
            if (u.name) userLookup.set(u.name.toLowerCase(), u._id);
        });
    }

    // Sets to track duplicates WITHIN the file during iteration
    const seenAssetTags = new Set();
    const seenSerialNumbers = new Set();

    // 4. Validate each row
    rows.forEach((row, idx) => {
        const rowNum = idx + 2; // Row number 1 is the header row
        let rowHasErrors = false;
        const rowErrors = [];

        const assetTag = getMappedValue(row, 'assetTag');
        const name = getMappedValue(row, 'name');
        const category = getMappedValue(row, 'category');
        const serialNumber = getMappedValue(row, 'serialNumber');
        const manufacturer = getMappedValue(row, 'manufacturer');
        const model = getMappedValue(row, 'model');
        const costStr = getMappedValue(row, 'cost');
        const status = getMappedValue(row, 'status');
        const notes = getMappedValue(row, 'notes');
        const condition = getMappedValue(row, 'condition');
        const assignedToVal = getMappedValue(row, 'assignedTo');

        let assignee = null;
        if (assignedToVal) {
            const cleanVal = assignedToVal.trim();
            const matchedUserId = userLookup.get(cleanVal.toLowerCase());
            if (matchedUserId) {
                assignee = matchedUserId;
            } else {
                warnings.push({ row: rowNum, field: 'assignedTo', message: `Employee "${assignedToVal}" not found by email, ID, or name. Asset will be imported as unassigned.` });
            }
        }

        // Check required fields
        if (!assetTag) {
            rowErrors.push({ row: rowNum, field: 'assetTag', message: 'Asset Tag is required.' });
            rowHasErrors = true;
        }
        if (!name) {
            rowErrors.push({ row: rowNum, field: 'name', message: 'Device Name is required.' });
            rowHasErrors = true;
        }
        if (!category) {
            rowErrors.push({ row: rowNum, field: 'category', message: 'Category is required.' });
            rowHasErrors = true;
        }

        // Duplicate Asset Tag Check
        if (assetTag) {
            const upperTag = assetTag.toUpperCase();
            if (seenAssetTags.has(upperTag)) {
                rowErrors.push({ row: rowNum, field: 'assetTag', message: `Duplicate Asset Tag "${assetTag}" found in import file.` });
                rowHasErrors = true;
            } else {
                seenAssetTags.add(upperTag);
                if (dbAssetTags.has(upperTag)) {
                    rowErrors.push({ row: rowNum, field: 'assetTag', message: `Asset Tag "${assetTag}" already exists in the database.` });
                    rowHasErrors = true;
                }
            }
        }

        // Duplicate Serial Number Check (if provided)
        if (serialNumber) {
            const upperSerial = serialNumber.toUpperCase();
            if (seenSerialNumbers.has(upperSerial)) {
                rowErrors.push({ row: rowNum, field: 'serialNumber', message: `Duplicate Serial Number "${serialNumber}" found in import file.` });
                rowHasErrors = true;
            } else {
                seenSerialNumbers.add(upperSerial);
                if (dbSerialNumbers.has(upperSerial)) {
                    rowErrors.push({ row: rowNum, field: 'serialNumber', message: `Serial Number "${serialNumber}" already exists in the database.` });
                    rowHasErrors = true;
                }
            }
        }

        // Date fields validations
        const purchaseDateStr = getMappedValue(row, 'purchaseDate');
        let purchaseDate = null;
        if (purchaseDateStr) {
            const parsed = Date.parse(purchaseDateStr);
            if (isNaN(parsed)) {
                rowErrors.push({ row: rowNum, field: 'purchaseDate', message: `Invalid purchase date format: "${purchaseDateStr}".` });
                rowHasErrors = true;
            } else {
                purchaseDate = new Date(parsed);
            }
        }

        const warrantyExpiryStr = getMappedValue(row, 'warrantyExpiry');
        let warrantyExpiry = null;
        if (warrantyExpiryStr) {
            const parsed = Date.parse(warrantyExpiryStr);
            if (isNaN(parsed)) {
                rowErrors.push({ row: rowNum, field: 'warrantyExpiry', message: `Invalid warranty expiry date format: "${warrantyExpiryStr}".` });
                rowHasErrors = true;
            } else {
                warrantyExpiry = new Date(parsed);
            }
        }

        const assignedDateStr = getMappedValue(row, 'assignedDate');
        let assignedDate = null;
        if (assignedDateStr) {
            const parsed = Date.parse(assignedDateStr);
            if (isNaN(parsed)) {
                rowErrors.push({ row: rowNum, field: 'assignedDate', message: `Invalid assigned date format: "${assignedDateStr}".` });
                rowHasErrors = true;
            } else {
                assignedDate = new Date(parsed);
            }
        }

        // If no assignedDate is provided but assignee is present, automatically assign date of importing
        if (!assignedDate && assignee) {
            assignedDate = new Date();
        }

        // Category validation
        if (category && !validCategoryNames.has(category.toLowerCase())) {
            rowErrors.push({ row: rowNum, field: 'category', message: `Category "${category}" is not registered or is inactive.` });
            rowHasErrors = true;
        }

        // Status validation (if status is mapped)
        if (status && !validStatusNames.has(status.toLowerCase())) {
            rowErrors.push({ row: rowNum, field: 'status', message: `Asset Status "${status}" is not registered or is inactive.` });
            rowHasErrors = true;
        }

        // Cost parse & validation
        let cost = undefined;
        if (costStr) {
            const parsedCost = parseFloat(costStr);
            if (isNaN(parsedCost) || parsedCost < 0) {
                rowErrors.push({ row: rowNum, field: 'cost', message: `Procurement Cost must be a positive number: "${costStr}".` });
                rowHasErrors = true;
            } else {
                cost = parsedCost;
            }
        }

        // Condition enum validation
        if (condition) {
            const allowedConditions = ['New', 'Good', 'Fair', 'Poor', 'Broken'];
            const matched = allowedConditions.find(c => c.toLowerCase() === condition.toLowerCase().trim());
            if (!matched) {
                rowErrors.push({ row: rowNum, field: 'condition', message: `Condition "${condition}" is invalid. Allowed: ${allowedConditions.join(', ')}.` });
                rowHasErrors = true;
            }
        }

        if (rowHasErrors) {
            errors.push(...rowErrors);
            invalidRows.push(row);
        } else {
            // Mapping to DB payload structure
            validRows.push({
                organizationId: tenantId || undefined,
                assetTag: assetTag.toUpperCase(),
                name,
                category,
                serialNumber: serialNumber || undefined,
                manufacturer: manufacturer || undefined,
                model: model || undefined,
                cost,
                status: status || (assignee ? 'Assigned' : undefined),
                condition: condition || 'New',
                notes: notes || '',
                purchaseDate: purchaseDate || undefined,
                warrantyExpiry: warrantyExpiry || undefined,
                assignee: assignee || undefined,
                assignedDate: assignedDate || undefined
            });
        }
    });

    return {
        validRows,
        invalidRows,
        errors,
        warnings
    };
};

/**
 * Validates and atomically imports spreadsheet rows in bulk.
 * Utilizes Mongoose transactions with standalone DB fallbacks.
 * @param {Array<Object>} rows - Raw data rows parsed from the spreadsheet.
 * @param {string} tenantId - The active tenant settings ID.
 * @param {Object} mappings - Key-value mapping HRMS field keys to Excel header strings.
 * @returns {Promise<Object>} Summary of import count and elapsed metrics.
 */
exports.bulkImportAssets = async (rows, tenantId, mappings) => {
    const startTime = Date.now();

    // 1. Run validation rules
    const validationResult = await exports.validateImportRows(rows, tenantId, mappings);
    const validationTime = Date.now() - startTime;

    if (validationResult.errors && validationResult.errors.length > 0) {
        const err = new AppError('Asset validation failed. Import aborted.', 400);
        err.errors = validationResult.errors;
        throw err;
    }

    const validRows = validationResult.validRows;
    if (validRows.length === 0) {
        return {
            success: true,
            count: 0,
            metrics: {
                validationMs: validationTime,
                insertionMs: 0,
                totalMs: Date.now() - startTime
            }
        };
    }

    const insertStart = Date.now();
    let session = null;
    try {
        session = await mongoose.startSession();
        session.startTransaction();
    } catch (e) {
        // Fallback for standalone MongoDB deployments which don't support sessions/transactions
        session = null;
    }

    try {
        // Batch insert using Mongoose insertMany
        let importedAssets;
        if (session) {
            importedAssets = await Asset.insertMany(validRows, { session });
            await session.commitTransaction();
        } else {
            importedAssets = await Asset.insertMany(validRows);
        }
        
        const insertionTime = Date.now() - insertStart;
        const totalTime = Date.now() - startTime;

        return {
            success: true,
            count: importedAssets.length,
            metrics: {
                validationMs: validationTime,
                insertionMs: insertionTime,
                totalMs: totalTime
            }
        };
    } catch (error) {
        if (session) {
            await session.abortTransaction();
        }
        throw error;
    } finally {
        if (session) {
            session.endSession();
        }
    }
};
