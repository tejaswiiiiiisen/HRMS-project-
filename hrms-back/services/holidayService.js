const Holiday = require('../models/Holiday');
const AppError = require('../utils/AppError');

/**
 * Fetches holidays with filtering (excludes soft-deleted by default).
 */
exports.getHolidays = async (queryParams = {}) => {
    const { year, country, type, status, includeDeleted } = queryParams;

    const filter = {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    // Soft delete filter (default: hide deleted)
    if (includeDeleted !== 'true') {
        filter.isDeleted = false;
    }

    if (country) filter.country = country.toUpperCase();
    if (type) filter.type = type;

    if (status === 'Expired') {
        filter.status = 'Active';
        filter.date = { ...filter.date, $lt: today };
    } else if (status === 'Active') {
        filter.status = 'Active';
        filter.date = { ...filter.date, $gte: today };
    } else if (status) {
        filter.status = status;
    }

    if (year) {
        const y = parseInt(year);
        filter.date = {
            ...filter.date,
            $gte: new Date(`${y}-01-01`),
            $lte: new Date(`${y}-12-31T23:59:59.999Z`)
        };
    }

    const holidays = await Holiday.find(filter)
        .sort({ date: 1 })
        .populate('createdBy', 'name')
        .populate('updatedBy', 'name')
        .lean();

    return holidays.map(h => {
        if (h.status === 'Active' && new Date(h.date) < today) {
            return { ...h, status: 'Expired' };
        }
        return h;
    });
};

/**
 * Fetches a single holiday by ID.
 */
exports.getHolidayById = async (id) => {
    const holiday = await Holiday.findById(id)
        .populate('createdBy', 'name')
        .populate('updatedBy', 'name');

    if (!holiday) throw new AppError('Holiday not found', 404);

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const holidayObj = holiday.toObject ? holiday.toObject() : holiday;
    if (holidayObj.status === 'Active' && new Date(holidayObj.date) < today) {
        holidayObj.status = 'Expired';
    }
    return holidayObj;
};

/**
 * Creates a new holiday with duplicate validation.
 */
exports.createHoliday = async (data, userId) => {
    // Duplicate check: same date + country + not deleted
    const existing = await Holiday.findOne({
        date: data.date,
        country: (data.country || 'IN').toUpperCase(),
        isDeleted: false
    });

    if (existing) {
        throw new AppError(
            `A holiday already exists on this date for country ${data.country || 'IN'}: "${existing.name}"`,
            409
        );
    }

    const holiday = await Holiday.create({
        ...data,
        country: (data.country || 'IN').toUpperCase(),
        createdBy: userId,
        updatedBy: userId
    });

    return holiday;
};

/**
 * Updates an existing holiday.
 */
exports.updateHoliday = async (id, data, userId) => {
    const holiday = await Holiday.findById(id);
    if (!holiday) throw new AppError('Holiday not found', 404);
    if (holiday.isDeleted) throw new AppError('Cannot update a deleted holiday. Restore it first.', 400);

    // If date or country changed, check for duplicates
    if (data.date || data.country) {
        const checkDate = data.date || holiday.date;
        const checkCountry = (data.country || holiday.country).toUpperCase();

        const duplicate = await Holiday.findOne({
            _id: { $ne: id },
            date: checkDate,
            country: checkCountry,
            isDeleted: false
        });

        if (duplicate) {
            throw new AppError(
                `Another holiday already exists on this date for ${checkCountry}: "${duplicate.name}"`,
                409
            );
        }
    }

    // Apply updates
    const allowedFields = ['name', 'date', 'country', 'state', 'type', 'description', 'status'];
    allowedFields.forEach(field => {
        if (data[field] !== undefined) {
            holiday[field] = field === 'country' ? data[field].toUpperCase() : data[field];
        }
    });
    holiday.updatedBy = userId;

    await holiday.save();
    return holiday;
};

/**
 * Soft deletes a holiday.
 */
exports.softDeleteHoliday = async (id, userId) => {
    const holiday = await Holiday.findById(id);
    if (!holiday) throw new AppError('Holiday not found', 404);
    if (holiday.isDeleted) throw new AppError('Holiday is already deleted', 400);

    holiday.isDeleted = true;
    holiday.deletedAt = new Date();
    holiday.updatedBy = userId;
    await holiday.save();

    return holiday;
};

/**
 * Restores a soft-deleted holiday.
 */
exports.restoreHoliday = async (id, userId) => {
    const holiday = await Holiday.findById(id);
    if (!holiday) throw new AppError('Holiday not found', 404);
    if (!holiday.isDeleted) throw new AppError('Holiday is not deleted', 400);

    // Check for duplicate after restore
    const duplicate = await Holiday.findOne({
        _id: { $ne: id },
        date: holiday.date,
        country: holiday.country,
        isDeleted: false
    });

    if (duplicate) {
        throw new AppError(
            `Cannot restore: another holiday "${duplicate.name}" already exists on this date for ${holiday.country}`,
            409
        );
    }

    holiday.isDeleted = false;
    holiday.deletedAt = null;
    holiday.updatedBy = userId;
    await holiday.save();

    return holiday;
};

/**
 * Bulk imports holidays from a parsed array. Skips duplicates.
 */
exports.bulkImportHolidays = async (records, userId) => {
    if (!Array.isArray(records) || records.length === 0) {
        throw new AppError('No valid holiday records provided for import', 400);
    }

    const results = { created: 0, skipped: 0, errors: [] };

    for (let i = 0; i < records.length; i++) {
        const record = records[i];
        try {
            if (!record.name || !record.date) {
                results.errors.push({ row: i + 1, message: 'Missing required fields: name or date' });
                results.skipped++;
                continue;
            }

            const parsedDate = new Date(record.date);
            if (isNaN(parsedDate.getTime())) {
                results.errors.push({ row: i + 1, message: `Invalid date: "${record.date}"` });
                results.skipped++;
                continue;
            }

            const country = (record.country || 'IN').toUpperCase();

            // Duplicate check
            const existing = await Holiday.findOne({
                date: parsedDate,
                country,
                isDeleted: false
            });

            if (existing) {
                results.errors.push({ row: i + 1, message: `Duplicate: "${record.name}" on ${record.date} for ${country}` });
                results.skipped++;
                continue;
            }

            await Holiday.create({
                name: record.name.trim(),
                date: parsedDate,
                country,
                state: record.state || null,
                type: record.type || 'National',
                description: record.description || '',
                status: 'Active',
                createdBy: userId,
                updatedBy: userId
            });

            results.created++;
        } catch (err) {
            results.errors.push({ row: i + 1, message: err.message });
            results.skipped++;
        }
    }

    return results;
};

/**
 * Utility: Check if a specific date is a holiday for a given country.
 * Consumed by attendance, leave, and payroll modules.
 */
exports.isHoliday = async (date, country = 'IN') => {
    const dayStart = new Date(date);
    dayStart.setHours(0, 0, 0, 0);
    const dayEnd = new Date(date);
    dayEnd.setHours(23, 59, 59, 999);

    const holiday = await Holiday.findOne({
        date: { $gte: dayStart, $lte: dayEnd },
        country: country.toUpperCase(),
        status: 'Active',
        isDeleted: false
    }).lean();

    return holiday ? { isHoliday: true, holiday } : { isHoliday: false, holiday: null };
};

/**
 * Utility: Get all holidays within a date range for a country.
 * Consumed by leave day calculation and payroll generation.
 */
exports.getHolidaysInRange = async (startDate, endDate, country = 'IN') => {
    const holidays = await Holiday.find({
        date: { $gte: new Date(startDate), $lte: new Date(endDate) },
        country: country.toUpperCase(),
        status: 'Active',
        isDeleted: false
    }).sort({ date: 1 }).lean();

    return holidays;
};
