const payrollService = require('../services/payrollService');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const DailyPayrollAccrual = require('../models/DailyPayrollAccrual');
const PayrollBatch = require('../models/PayrollBatch');
const PayrollRecord = require('../models/PayrollRecord');
const path = require('path');
const fs = require('fs');
const payslipPdfService = require('../services/payslipPdfService');
const PayrollLock = require('../models/PayrollLock');

/**
 * @swagger
 * tags:
 *   name: Payroll
 *   description: Payroll calculation and reporting management endpoints
 */

/**
 * @swagger
 * /payroll/batches:
 *   get:
 *     summary: Retrieve background run batches (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Number of records per page
 *     responses:
 *       200:
 *         description: Batches retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                 meta:
 *                   type: object
 *                   properties:
 *                     totalCount:
 *                       type: integer
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 */
exports.getPayrollBatches = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page, 10);
    const limit = parseInt(req.query.limit, 10);

    const filter = {};
    if (req.user.organizationId) {
        filter.organizationId = req.user.organizationId;
    }

    const totalCount = await PayrollBatch.countDocuments(filter);
    let query = PayrollBatch.find(filter)
        .sort({ processedAt: -1, createdAt: -1 })
        .populate('processedBy', 'name email');

    if (page && limit) {
        const skip = (page - 1) * limit;
        query = query.skip(skip).limit(limit);
    }

    const batches = await query.lean();
    res.status(200).json({
        success: true,
        data: batches,
        meta: {
            totalCount,
            page: page || 1,
            limit: limit || totalCount
        }
    });
});

/**
 * @swagger
 * /payroll/batches/{batchId}/records:
 *   get:
 *     summary: Retrieve detailed employee payroll records inside a run batch (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: batchId
 *         required: true
 *         schema:
 *           type: string
 *         description: Hexadecimal ObjectId of the PayrollBatch
 *     responses:
 *       200:
 *         description: Records retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                 meta:
 *                   type: object
 *                   properties:
 *                     totalCount:
 *                       type: integer
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 */
exports.getBatchRecords = asyncHandler(async (req, res, next) => {
    const { batchId } = req.params;
    if (!batchId) throw new AppError('Batch ID is required', 400);

    const records = await payrollService.getBatchRecords(batchId, req.user.organizationId);
    res.status(200).json({
        success: true,
        data: records,
        meta: {
            totalCount: records.length,
            page: 1,
            limit: records.length
        }
    });
});

/**
 * @swagger
 * /payroll/run:
 *   post:
 *     summary: Initiate asynchronous background payroll calculation run (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - month
 *               - year
 *             properties:
 *               month:
 *                 type: integer
 *                 minimum: 1
 *                 maximum: 12
 *               year:
 *                 type: integer
 *     responses:
 *       202:
 *         description: Processing started in background
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 *       409:
 *         description: Conflict - Payroll calculations are already running for this period
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 message:
 *                   type: string
 */
exports.runBatch = asyncHandler(async (req, res, next) => {
    const { month, year } = req.body;
    if (!month || !year) {
        throw new AppError('Month and Year are required in body parameters', 400);
    }
    
    // mathematical restriction: cannot run payroll for future months
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    if (Number(year) > currentYear || (Number(year) === currentYear && Number(month) > currentMonth)) {
        throw new AppError('Payroll cannot be calculated for upcoming months.', 400);
    }

    const organizationId = req.user.organizationId;

    // Check if existing batch is finalized
    const existingBatch = await PayrollBatch.findOne({ month: Number(month), year: Number(year), organizationId });
    if (existingBatch) {
        // Delete it and its records to allow a clean recalculation
        await PayrollRecord.deleteMany({ batchId: existingBatch._id });
        await PayrollBatch.deleteOne({ _id: existingBatch._id });
    }

    const lockKey = `payroll_${month}_${year}`;

    // Acquire lock atomically using database unique key index
    try {
        await PayrollLock.create({ key: lockKey });
    } catch (err) {
        if (err.code === 11000) {
            throw new AppError('Payroll calculations are already running for this period.', 409);
        }
        throw err;
    }
    
    const adminUserId = req.user.id;
    
    // Fire-and-forget async call
    payrollService.runBatchPayroll(Number(month), Number(year), adminUserId, organizationId).catch(err => {
        console.error('Background Payroll Batch Error:', err);
    });
    
    // Return immediately to the client
    res.status(202).json({
        success: true,
        message: 'Payroll processing started in background'
    });
});

/**
 * @swagger
 * /payroll/my-slips:
 *   get:
 *     summary: Retrieve historical payslips for the authenticated employee (ESS)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Payslips retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                 meta:
 *                   type: object
 *                   properties:
 *                     totalCount:
 *                       type: integer
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 */
exports.getMyPayslips = asyncHandler(async (req, res, next) => {
    const employeeUserId = req.user.id;
    const slips = await payrollService.getMyPayslips(employeeUserId);
    
    res.status(200).json({
        success: true,
        data: slips,
        meta: {
            totalCount: slips.length,
            page: 1,
            limit: slips.length
        }
    });
});

/**
 * @swagger
 * /payroll/real-time:
 *   get:
 *     summary: Retrieve real-time month-to-date accruals (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *         description: Page number for pagination
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *         description: Number of records per page
 *     responses:
 *       200:
 *         description: Accruals retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 success:
 *                   type: boolean
 *                 data:
 *                   type: array
 *                   items:
 *                     type: object
 *                 meta:
 *                   type: object
 *                   properties:
 *                     totalCount:
 *                       type: integer
 *                     page:
 *                       type: integer
 *                     limit:
 *                       type: integer
 */
exports.getRealTimeAccrual = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const today = new Date();
    const currentMonth = today.getMonth() + 1;
    const currentYear = today.getFullYear();

    // Cleanup orphaned DailyPayrollAccrual records (e.g. from database reseeding)
    const User = require('../models/User');
    let deleteFilter;
    if (req.user.organizationId) {
        const orgUserIds = await User.find({ organizationId: req.user.organizationId }).distinct('_id');
        const activeOrgUserIds = await User.find({ organizationId: req.user.organizationId, isActive: true }).distinct('_id');
        deleteFilter = {
            month: currentMonth,
            year: currentYear,
            employee: { $in: orgUserIds, $nin: activeOrgUserIds }
        };
    } else {
        const activeUserIds = await User.find({ isActive: true }).distinct('_id');
        deleteFilter = {
            month: currentMonth,
            year: currentYear,
            employee: { $nin: activeUserIds }
        };
    }
    await DailyPayrollAccrual.deleteMany(deleteFilter);

    // Recalculate MTD accrual logs on the fly for all active employees to ensure real-time accuracy (e.g. after marking Absents)
    const activeUsersMatch = req.user.organizationId 
        ? { organizationId: req.user.organizationId, isActive: true } 
        : { isActive: true };
    
    const activeUsers = await User.find(activeUsersMatch);
    if (activeUsers.length > 0) {
        const payrollCronService = require('../services/payrollCronService');
        for (const emp of activeUsers) {
            await payrollCronService.calculateEmployeeAccrual(emp, currentMonth, currentYear, today);
        }
    }

    const { search } = req.query;
    const matchObj = { month: currentMonth, year: currentYear };
    const userFilter = {};
    if (req.user.organizationId) {
        userFilter.organizationId = req.user.organizationId;
    }
    if (search) {
        userFilter.$or = [
            { name: { $regex: search, $options: 'i' } },
            { employeeId: { $regex: search, $options: 'i' } },
            { 'profile.employment.department': { $regex: search, $options: 'i' } }
        ];
    }

    if (req.user.organizationId || search) {
        const userIds = await User.find(userFilter).distinct('_id');
        matchObj.employee = { $in: userIds };
    }

    const totalCount = await DailyPayrollAccrual.countDocuments(matchObj);
    const accruals = await DailyPayrollAccrual.find(matchObj)
        .populate('employee', 'name employeeId profile.employment.department profile.employment.designation')
        .skip(skip)
        .limit(limit)
        .lean();

    // Stats and total employee count are organization-wide and should not be filtered by employee search queries
    const statsMatchObj = { month: currentMonth, year: currentYear };
    if (req.user.organizationId) {
        const orgUserIds = await User.find({ organizationId: req.user.organizationId, isActive: true }).distinct('_id');
        statsMatchObj.employee = { $in: orgUserIds };
    }

    const globalTotalCount = await DailyPayrollAccrual.countDocuments(statsMatchObj);

    const aggregateData = await DailyPayrollAccrual.aggregate([
        { $match: statsMatchObj },
        {
            $group: {
                _id: null,
                totalGross: { $sum: '$accruedGross' },
                totalDeductions: { $sum: { $add: ['$accruedDeductions', { $ifNull: ['$lwpDeduction', 0] }] } },
                totalNetPay: { $sum: '$accruedNetPay' }
            }
        }
    ]);

    const stats = aggregateData[0] || { totalGross: 0, totalDeductions: 0, totalNetPay: 0 };

    res.status(200).json({
        success: true,
        data: accruals,
        totalCount, // Added top-level count for frontend dashboard compatibility
        stats: {
            totalEmployees: globalTotalCount,
            totalGross: stats.totalGross,
            totalDeductions: stats.totalDeductions,
            totalNetPay: stats.totalNetPay
        },
        meta: {
            totalCount,
            page,
            limit
        }
    });
});

/**
 * @swagger
 * /payroll/payslip/{recordId}/download:
 *   get:
 *     summary: Download a PDF payslip for a specific payroll record
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: recordId
 *         required: true
 *         schema:
 *           type: string
 *         description: Hexadecimal ObjectId of the PayrollRecord
 *     responses:
 *       200:
 *         description: PDF file returned successfully
 *         content:
 *           application/pdf:
 *             schema:
 *               type: string
 *               format: binary
 */
exports.downloadPayslip = asyncHandler(async (req, res, next) => {
    const { recordId } = req.params;
    if (!recordId) throw new AppError('Record ID is required', 400);

    const record = await PayrollRecord.findById(recordId);
    if (!record) throw new AppError('Payroll record not found', 404);

    // Access Scope check: Employee can only download their own payslip
    if (req.user.role === 'employee' && req.user.id !== record.employeeId.toString()) {
        throw new AppError('Access Denied: You are not authorized to download this payslip', 403);
    }

    // Tenant segregation check: cannot download if belonging to another organization
    if (req.user.organizationId && record.organizationId && record.organizationId.toString() !== req.user.organizationId.toString()) {
        throw new AppError('Access Denied: You do not have permission to access this payslip', 403);
    }

    const filename = `payslip_${recordId}.pdf`;
    const relativePath = `/uploads/payslips/${filename}`;
    const absolutePath = path.join(__dirname, '..', 'uploads', 'payslips', filename);

    // Dynamically generate and store if file doesn't exist on disk
    if (!fs.existsSync(absolutePath)) {
        await payslipPdfService.generatePayslipPdf(record, absolutePath);
        record.payslipPdfUrl = relativePath;
        await record.save();
    }

    const cleanEmployeeName = record.employeeName.replace(/[^a-zA-Z0-9]/g, '_');
    const downloadName = `payslip_${cleanEmployeeName}_${recordId}.pdf`;

    res.download(absolutePath, downloadName);
});

/**
 * @swagger
 * /payroll/history:
 *   get:
 *     summary: Retrieve paginated finalized rolling payroll batches/snapshots (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: query
 *         name: page
 *         schema:
 *           type: integer
 *       - in: query
 *         name: limit
 *         schema:
 *           type: integer
 *     responses:
 *       200:
 *         description: Payroll history retrieved successfully
 */
exports.getPayrollHistory = asyncHandler(async (req, res, next) => {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = parseInt(req.query.limit, 10) || 10;
    const skip = (page - 1) * limit;

    const filter = {};
    if (req.user.organizationId) {
        filter.organizationId = req.user.organizationId;
    }

    const totalCount = await PayrollBatch.countDocuments(filter);
    const batches = await PayrollBatch.find(filter)
        .sort({ processedAt: -1, createdAt: -1 })
        .populate('processedBy', 'name email')
        .skip(skip)
        .limit(limit)
        .lean();

    res.status(200).json({
        success: true,
        data: batches,
        totalCount
    });
});

/**
 * @swagger
 * /payroll/finalize-month:
 *   post:
 *     summary: Finalize and freeze the payroll month (HR/Admin only)
 *     tags: [Payroll]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - month
 *               - year
 *             properties:
 *               month:
 *                 type: integer
 *               year:
 *                 type: integer
 *     responses:
 *       200:
 *         description: Payroll month finalization processing started
 */
exports.finalizeMonth = asyncHandler(async (req, res, next) => {
    const { month, year } = req.body;
    if (!month || !year) {
        throw new AppError('Month and Year are required in body parameters', 400);
    }
    
    const currentYear = new Date().getFullYear();
    const currentMonth = new Date().getMonth() + 1;
    if (Number(year) > currentYear || (Number(year) === currentYear && Number(month) > currentMonth)) {
        throw new AppError('Payroll cannot be calculated for upcoming months.', 400);
    }

    const organizationId = req.user.organizationId;
    const batch = await PayrollBatch.findOne({ month: Number(month), year: Number(year), organizationId });
    if (!batch) {
        throw new AppError('Payroll batch for this period not found.', 404);
    }

    batch.isFinalized = true;
    await batch.save();

    // Auto-generate payslip PDFs for each record in this batch
    const records = await PayrollRecord.find({ batchId: batch._id });
    const fs = require('fs');
    const path = require('path');
    const payslipPdfService = require('../services/payslipPdfService');

    for (const record of records) {
        const filename = `payslip_${record._id}.pdf`;
        const relativePath = `/uploads/payslips/${filename}`;
        const absolutePath = path.join(__dirname, '..', 'uploads', 'payslips', filename);

        if (!fs.existsSync(absolutePath)) {
            await payslipPdfService.generatePayslipPdf(record, absolutePath);
            record.payslipPdfUrl = relativePath;
            await record.save();
        } else if (!record.payslipPdfUrl) {
            record.payslipPdfUrl = relativePath;
            await record.save();
        }
    }

    res.status(200).json({
        success: true,
        message: 'Payroll finalized and payslips generated successfully.',
        data: batch
    });
});

exports.getBatchRecordsByPeriod = asyncHandler(async (req, res, next) => {
    const { month, year } = req.query;
    if (!month || !year) {
        throw new AppError('Month and Year query parameters are required', 400);
    }

    const organizationId = req.user.organizationId;
    const batch = await PayrollBatch.findOne({ month: Number(month), year: Number(year), organizationId })
        .populate('processedBy', 'name email');

    if (!batch) {
        return res.status(200).json({
            success: true,
            data: null
        });
    }

    // Automatically recalculate on-the-fly to ensure latest profile details are included
    await payrollService.recalculateBatch(batch._id, organizationId);

    const records = await PayrollRecord.find({ batchId: batch._id })
        .populate('employeeId', 'name email profile.employment.department')
        .sort({ sNo: 1 })
        .lean();

    res.status(200).json({
        success: true,
        data: {
            batch,
            records
        }
    });
});

exports.exportBatchExcel = asyncHandler(async (req, res, next) => {
    const { batchId } = req.query;
    if (!batchId) {
        throw new AppError('Batch ID is required', 400);
    }

    const organizationId = req.user.organizationId;
    const batch = await PayrollBatch.findById(batchId);
    if (!batch) {
        throw new AppError('Payroll batch not found', 404);
    }

    if (organizationId && batch.organizationId && batch.organizationId.toString() !== organizationId.toString()) {
        throw new AppError('Access Denied: You do not have permission to access this payroll batch', 403);
    }

    // Automatically recalculate on-the-fly to ensure latest profile details are included
    await payrollService.recalculateBatch(batch._id, organizationId);

    let records = await PayrollRecord.find({ batchId: batch._id })
        .populate({
            path: 'employeeId',
            select: 'name email profile.employment.department profile.employment.designation profile.employment.joiningDate profile.financial.bankDetails'
        })
        .sort({ sNo: 1 })
        .lean();

    // Map fields from employee profile if they are empty or 'N/A' (e.g., from old database records)
    records = records.map(r => {
        const emp = r.employeeId;
        if (emp) {
            if (!r.designation || r.designation === 'N/A') {
                r.designation = emp.profile?.employment?.designation || '';
            }
            if (!r.department || r.department === 'N/A') {
                r.department = emp.profile?.employment?.department || '';
            }
            if (!r.bankName || r.bankName === 'N/A') {
                r.bankName = emp.profile?.financial?.bankDetails?.bankName || '';
            }
            if (!r.accountNumber || r.accountNumber === 'N/A') {
                r.accountNumber = emp.profile?.financial?.bankDetails?.accountNumber || '';
            }
            if (!r.ifscCode || r.ifscCode === 'N/A') {
                r.ifscCode = emp.profile?.financial?.bankDetails?.ifscCode || '';
            }
            if (!r.dateOfJoining) {
                r.dateOfJoining = emp.profile?.employment?.joiningDate || null;
            }
        }

        // Clean values to show as blanks
        r.department = (r.department === 'N/A' || !r.department) ? '' : r.department;
        r.designation = (r.designation === 'N/A' || !r.designation) ? '' : r.designation;
        r.empIdString = (r.empIdString === 'N/A' || !r.empIdString) ? '' : r.empIdString;
        r.bankName = (r.bankName === 'N/A' || !r.bankName) ? '' : r.bankName;
        r.accountNumber = (r.accountNumber === 'N/A' || !r.accountNumber) ? '' : r.accountNumber;
        r.ifscCode = (r.ifscCode === 'N/A' || !r.ifscCode) ? '' : r.ifscCode;
        return r;
    });

    const workbook = await payrollService.generateExcelWorkbook(records, batch.month, batch.year);
    const buffer = await workbook.xlsx.writeBuffer();

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename=payroll_${batch.month}_${batch.year}.xlsx`);
    res.send(buffer);
});

exports.sendPayslipEmail = asyncHandler(async (req, res, next) => {
    const { recordId } = req.params;
    if (!recordId) throw new AppError('Record ID is required', 400);

    const record = await PayrollRecord.findById(recordId);
    if (!record) throw new AppError('Payroll record not found', 404);

    // Tenant isolation check
    if (req.user.organizationId && record.organizationId && record.organizationId.toString() !== req.user.organizationId.toString()) {
        throw new AppError('Access Denied: You do not have permission to access this payroll record', 403);
    }

    const employee = await User.findById(record.employeeId);
    if (!employee) throw new AppError('Employee user not found', 404);

    const PayrollBatch = require('../models/PayrollBatch');
    const batch = await PayrollBatch.findById(record.batchId);
    if (!batch) throw new AppError('Associated payroll batch not found', 404);

    const fs = require('fs');
    const path = require('path');
    const filename = `payslip_${recordId}.pdf`;
    const relativePath = `/uploads/payslips/${filename}`;
    const absolutePath = path.join(__dirname, '..', 'uploads', 'payslips', filename);

    // Generate PDF if it doesn't exist
    if (!fs.existsSync(absolutePath)) {
        const payslipPdfService = require('../services/payslipPdfService');
        await payslipPdfService.generatePayslipPdf(record, absolutePath);
        record.payslipPdfUrl = relativePath;
        await record.save();
    } else if (!record.payslipPdfUrl) {
        record.payslipPdfUrl = relativePath;
        await record.save();
    }

    // Company Settings for name
    const CompanySettings = require('../models/CompanySettings');
    const Company = require('../models/Company');
    const settings = await CompanySettings.findOne(
        record.organizationId ? { organizationId: record.organizationId } : { organizationId: null }
    ).lean();
    const company = record.organizationId ? await Company.findById(record.organizationId).lean() : null;
    const orgName = settings?.companyName || company?.companyName || 'HRMS Technologies';

    // Format period
    const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    const monthYearStr = `${months[batch.month - 1]} ${batch.year}`;

    // Subject
    const subject = `Salary Payslip - ${monthYearStr}`;

    // Email Body HTML
    const emailHtml = `
        <div style="font-family: Arial, sans-serif; line-height: 1.6; color: #333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
            <p>Hello ${record.employeeName},</p>
            <p>Your salary has been processed successfully.</p>
            <p>Please find your payslip attached for the month of <strong>${monthYearStr}</strong>.</p>
            <p>If you have any questions regarding your payroll, please contact your HR department.</p>
            <br/>
            <p>Regards,</p>
            <p><strong>${orgName}</strong></p>
        </div>
    `;

    // Send email with attachment
    const emailService = require('../services/emailService');
    await emailService.sendEmail({
        to: employee.email,
        subject,
        html: emailHtml,
        attachments: [
            {
                filename: `payslip_${record.employeeName.replace(/[^a-zA-Z0-9]/g, '_')}_${monthYearStr.replace(/\s+/g, '_')}.pdf`,
                path: absolutePath
            }
        ]
    });

    record.payslipSent = true;
    record.payslipSentAt = new Date();
    await record.save();

    res.status(200).json({
        success: true,
        message: `Payslip email sent to ${employee.email} successfully.`
    });
});