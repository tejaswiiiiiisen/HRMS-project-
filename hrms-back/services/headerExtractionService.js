const ExcelJS = require('exceljs');
const path = require('path');
const fs = require('fs');
const AppError = require('../utils/AppError');

/**
 * Extracts column headers from the first row of a spreadsheet (xlsx, csv).
 * Throws a migration warning for legacy xls formats.
 * @param {string} filePath - Path to the spreadsheet file
 * @returns {Promise<string[]>} List of column headers
 */
exports.extractHeaders = async (filePath) => {
    if (!filePath || !fs.existsSync(filePath)) {
        throw new AppError('File path is invalid or file does not exist.', 400);
    }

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
        const headerRow = worksheet.getRow(1);
        headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
            const val = cell.text ? cell.text.trim() : '';
            if (val) {
                headers.push(val);
            }
        });

        if (headers.length === 0) {
            throw new AppError('No headers found in the first row of the sheet.', 400);
        }

        return headers;
    } catch (error) {
        if (error.statusCode) throw error;
        throw new AppError(`Failed to extract headers: ${error.message}`, 400);
    }
};
