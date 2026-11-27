const holidayService = require('../services/holidayService');
const asyncHandler = require('../utils/asyncHandler');
const exceljs = require('exceljs');

/**
 * GET /holidays — List all holidays (all authenticated users)
 */
exports.listHolidays = asyncHandler(async (req, res) => {
    const holidays = await holidayService.getHolidays(req.query);
    res.status(200).json({ success: true, holidays });
});

/**
 * GET /holidays/:id — Get single holiday
 */
exports.getHoliday = asyncHandler(async (req, res) => {
    const holiday = await holidayService.getHolidayById(req.params.id);
    res.status(200).json({ success: true, holiday });
});

/**
 * POST /holidays — Create a holiday (Admin only)
 */
exports.createHoliday = asyncHandler(async (req, res) => {
    const holiday = await holidayService.createHoliday(req.body, req.user.id);

    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        orgId: req.user.organizationId,
        title: 'New Holiday Created',
        message: `A new holiday "${holiday.name}" has been scheduled for ${new Date(holiday.date).toLocaleDateString()}.`,
        type: 'Holiday',
        link: '/holidays'
    });

    res.status(201).json({ success: true, message: 'Holiday created successfully', holiday });
});

/**
 * PUT /holidays/:id — Update a holiday (Admin only)
 */
exports.updateHoliday = asyncHandler(async (req, res) => {
    const holiday = await holidayService.updateHoliday(req.params.id, req.body, req.user.id);
    res.status(200).json({ success: true, message: 'Holiday updated successfully', holiday });
});

/**
 * DELETE /holidays/:id — Soft delete a holiday (Admin only)
 */
exports.deleteHoliday = asyncHandler(async (req, res) => {
    await holidayService.softDeleteHoliday(req.params.id, req.user.id);
    res.status(200).json({ success: true, message: 'Holiday deleted successfully' });
});

/**
 * PATCH /holidays/:id/restore — Restore a soft-deleted holiday (Admin only)
 */
exports.restoreHoliday = asyncHandler(async (req, res) => {
    const holiday = await holidayService.restoreHoliday(req.params.id, req.user.id);
    res.status(200).json({ success: true, message: 'Holiday restored successfully', holiday });
});

/**
 * POST /holidays/bulk-import — Bulk import from CSV/Excel (Admin only)
 * Accepts multipart/form-data with a single file field named 'file'
 */
exports.bulkImport = asyncHandler(async (req, res) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'No file uploaded. Please upload a CSV or Excel file.' });
    }

    const mime = req.file.mimetype;
    const originalName = req.file.originalname.toLowerCase();
    const records = [];

    // Parse CSV
    if (mime === 'text/csv' || originalName.endsWith('.csv')) {
        const csvContent = req.file.buffer.toString('utf-8');
        const lines = csvContent.split('\n').filter(line => line.trim());
        
        if (lines.length < 2) {
            return res.status(400).json({ success: false, message: 'CSV file must have a header row and at least one data row.' });
        }

        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
        const nameIdx = headers.indexOf('name');
        const dateIdx = headers.indexOf('date');
        const countryIdx = headers.indexOf('country');
        const stateIdx = headers.indexOf('state');
        const typeIdx = headers.indexOf('type');
        const descIdx = headers.findIndex(h => h === 'description' || h === 'desc');

        if (nameIdx === -1 || dateIdx === -1) {
            return res.status(400).json({ success: false, message: 'CSV must contain "name" and "date" columns.' });
        }

        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map(c => c.trim());
            records.push({
                name: cols[nameIdx] || '',
                date: cols[dateIdx] || '',
                country: countryIdx !== -1 ? cols[countryIdx] : 'IN',
                state: stateIdx !== -1 ? cols[stateIdx] : null,
                type: typeIdx !== -1 ? cols[typeIdx] : 'National',
                description: descIdx !== -1 ? cols[descIdx] : ''
            });
        }
    }
    // Parse Excel
    else if (
        mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        mime === 'application/vnd.ms-excel' ||
        originalName.endsWith('.xlsx') ||
        originalName.endsWith('.xls')
    ) {
        const workbook = new exceljs.Workbook();
        await workbook.xlsx.load(req.file.buffer);
        const worksheet = workbook.worksheets[0];

        if (!worksheet || worksheet.rowCount < 2) {
            return res.status(400).json({ success: false, message: 'Excel file must have a header row and at least one data row.' });
        }

        const headerRow = worksheet.getRow(1);
        const headers = [];
        headerRow.eachCell((cell, colNumber) => {
            headers[colNumber] = (cell.value || '').toString().trim().toLowerCase();
        });

        const nameCol = Object.entries(headers).find(([, v]) => v === 'name')?.[0];
        const dateCol = Object.entries(headers).find(([, v]) => v === 'date')?.[0];
        const countryCol = Object.entries(headers).find(([, v]) => v === 'country')?.[0];
        const stateCol = Object.entries(headers).find(([, v]) => v === 'state')?.[0];
        const typeCol = Object.entries(headers).find(([, v]) => v === 'type')?.[0];
        const descCol = Object.entries(headers).find(([, v]) => v === 'description' || v === 'desc')?.[0];

        if (!nameCol || !dateCol) {
            return res.status(400).json({ success: false, message: 'Excel must contain "name" and "date" columns.' });
        }

        for (let i = 2; i <= worksheet.rowCount; i++) {
            const row = worksheet.getRow(i);
            const getCellValue = (col) => {
                if (!col) return null;
                const cell = row.getCell(parseInt(col));
                return cell.value ? cell.value.toString().trim() : '';
            };

            records.push({
                name: getCellValue(nameCol),
                date: getCellValue(dateCol),
                country: getCellValue(countryCol) || 'IN',
                state: getCellValue(stateCol) || null,
                type: getCellValue(typeCol) || 'National',
                description: getCellValue(descCol) || ''
            });
        }
    } else {
        return res.status(400).json({ success: false, message: 'Unsupported file format. Please upload a CSV (.csv) or Excel (.xlsx) file.' });
    }

    const results = await holidayService.bulkImportHolidays(records, req.user.id);

    res.status(200).json({
        success: true,
        message: `Import complete: ${results.created} created, ${results.skipped} skipped.`,
        results
    });
});
