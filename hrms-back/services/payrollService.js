const PayrollBatch = require('../models/PayrollBatch');
const PayrollRecord = require('../models/PayrollRecord');
const User = require('../models/User');
const Loan = require('../models/Loan');
const Leave = require('../models/Leave');
const CompanySettings = require('../models/CompanySettings');
const Holiday = require('../models/Holiday');
const Attendance = require('../models/Attendance');
const AppError = require('../utils/AppError');
const mongoose = require('mongoose');
const exceljs = require('exceljs');
const cloudinary = require('cloudinary').v2;
const fs = require('fs');
const path = require('path');

const getDeductionAmount = (deductionsList, keywords) => {
    if (!deductionsList || !Array.isArray(deductionsList)) return 0;
    const match = deductionsList.find(d => {
        if (!d.name) return false;
        const normalized = d.name.toLowerCase().trim();
        return keywords.some(kw => normalized === kw || normalized.includes(kw));
    });
    return match ? (match.amount || 0) : 0;
};

exports.calculatePayrollForEmployee = ({
    emp,
    month,
    year,
    monthStart,
    monthEnd,
    workingDays,
    holidayDates,
    employeeLeaves,
    employeeAttendances,
    today = new Date()
}) => {
    const daysOfWeekNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const attendanceMap = new Map(employeeAttendances.map(a => [a.dateString, a]));

    // Pre-calculate leave maps for split quota handling (e.g. sick leave with 3 paid, 2 unpaid days)
    const leavesUnpaidDaysMap = new Map();
    const leavesPaidDaysMap = new Map();

    for (const leave of (employeeLeaves || [])) {
        const lStart = new Date(leave.startDate);
        const lEnd = new Date(leave.endDate);
        
        // Get all calendar days in this leave range that are working days (not holiday and not weekend)
        const leaveDays = [];
        const cur = new Date(Date.UTC(lStart.getUTCFullYear(), lStart.getUTCMonth(), lStart.getUTCDate()));
        const end = new Date(Date.UTC(lEnd.getUTCFullYear(), lEnd.getUTCMonth(), lEnd.getUTCDate()));
        
        while (cur <= end) {
            const yearVal = cur.getUTCFullYear();
            const monthVal = String(cur.getUTCMonth() + 1).padStart(2, '0');
            const dayVal = String(cur.getUTCDate()).padStart(2, '0');
            const dateStr = `${yearVal}-${monthVal}-${dayVal}`;
            const dayOfWeek = daysOfWeekNames[cur.getUTCDay()];
            
            const isWorkingDay = workingDays.includes(dayOfWeek);
            const isHoliday = holidayDates.has(dateStr);
            
            // Only count working days in the leave range
            if (isWorkingDay && !isHoliday) {
                leaveDays.push({
                    dateStr,
                    weight: leave.isHalfDay ? 0.5 : 1
                });
            }
            cur.setUTCDate(cur.getUTCDate() + 1);
        }
        
        // Distribute paidDays and unpaidDays (if leaveType is Unpaid, everything is unpaid)
        let paidRemaining = leave.paidDays !== undefined 
            ? leave.paidDays 
            : (leave.leaveType === 'Unpaid' ? 0 : leaveDays.reduce((sum, d) => sum + d.weight, 0));
        
        for (const d of leaveDays) {
            if (paidRemaining >= d.weight) {
                leavesPaidDaysMap.set(d.dateStr, (leavesPaidDaysMap.get(d.dateStr) || 0) + d.weight);
                paidRemaining -= d.weight;
            } else if (paidRemaining > 0) {
                const paidPart = paidRemaining;
                const unpaidPart = d.weight - paidRemaining;
                leavesPaidDaysMap.set(d.dateStr, (leavesPaidDaysMap.get(d.dateStr) || 0) + paidPart);
                leavesUnpaidDaysMap.set(d.dateStr, (leavesUnpaidDaysMap.get(d.dateStr) || 0) + unpaidPart);
                paidRemaining = 0;
            } else {
                leavesUnpaidDaysMap.set(d.dateStr, (leavesUnpaidDaysMap.get(d.dateStr) || 0) + d.weight);
            }
        }
    }

    const rawJoinDate = emp.profile?.employment?.joiningDate;
    const joinDate = rawJoinDate ? new Date(rawJoinDate) : null;
    let joinDateStr = '';
    if (joinDate && !isNaN(joinDate.getTime())) {
        const jYear = joinDate.getFullYear();
        const jMonth = String(joinDate.getMonth() + 1).padStart(2, '0');
        const jDay = String(joinDate.getDate()).padStart(2, '0');
        joinDateStr = `${jYear}-${jMonth}-${jDay}`;
    }

    const todayYear = today.getFullYear();
    const todayMonth = today.getMonth() + 1; // 1-12
    let endDay;

    const maxDayInMonth = new Date(year, month, 0).getDate();
    const passedEndDay = monthEnd ? monthEnd.getUTCDate() : maxDayInMonth;

    if (year < todayYear || (year === todayYear && month < todayMonth)) {
        // Selected month/year is in the past, endDay is the passed end day
        endDay = passedEndDay;
    } else if (year === todayYear && month === todayMonth) {
        // Selected month/year is the current month:
        // If the passed end day is the last day of the month (manual payroll batch run),
        // we limit it to yesterday (today.getDate() - 1).
        // Otherwise (rolling daily accrual), we use the passed end day directly.
        if (passedEndDay === maxDayInMonth) {
            endDay = today.getDate() - 1;
        } else {
            endDay = passedEndDay;
        }
    } else {
        // Selected month/year is in the future, endDay is 0 (ignoring all days)
        endDay = 0;
    }

    const totalCalendarDays = maxDayInMonth;
    let preJoiningDays = 0;
    if (joinDate && !isNaN(joinDate.getTime())) {
        const joinYear = joinDate.getFullYear();
        const joinMonth = joinDate.getMonth() + 1;
        if (joinYear > year || (joinYear === year && joinMonth > month)) {
            preJoiningDays = maxDayInMonth;
        } else if (joinYear === year && joinMonth === month) {
            preJoiningDays = joinDate.getDate() - 1;
        } else {
            preJoiningDays = 0;
        }
    }

    let weekendsCount = 0;
    let holidaysCount = 0;
    let workingDaysCount = 0;

    let presentDays = 0;
    let absentDays = 0;
    let paidLeaveDays = 0;
    let unpaidLeaveDays = 0;

    for (let day = 1; day <= endDay; day++) {
        const current = new Date(Date.UTC(year, month - 1, day));
        const yearVal = current.getUTCFullYear();
        const monthVal = String(current.getUTCMonth() + 1).padStart(2, '0');
        const dayVal = String(current.getUTCDate()).padStart(2, '0');
        const dateStr = `${yearVal}-${monthVal}-${dayVal}`;
        const dayOfWeek = daysOfWeekNames[current.getUTCDay()];

        const isWorkingDay = workingDays.includes(dayOfWeek);
        const isHoliday = holidayDates.has(dateStr);

        // Check if day is before joining date
        if (joinDateStr && dateStr < joinDateStr) {
            continue;
        }

        // Increment day types since joining
        if (!isWorkingDay) {
            weekendsCount++;
        } else if (isHoliday) {
            holidaysCount++;
        } else {
            workingDaysCount++;
        }

        // Check approved leaves overlapping this day using pre-calculated maps
        const hasUnpaidLeaveWeight = leavesUnpaidDaysMap.get(dateStr) || 0;
        const hasPaidLeaveWeight = leavesPaidDaysMap.get(dateStr) || 0;
        const totalLeaveWeight = hasUnpaidLeaveWeight + hasPaidLeaveWeight;

        if (!isWorkingDay || isHoliday) {
            // Non-working day (weekend) or holiday is paid by default.
            // Even if leaves are booked on these days, we do not increment leave days (paid or unpaid) 
            // since they are already covered/paid as weekends or holidays.
        } else {
            // Working day: determine attendance/leaves
            if (totalLeaveWeight >= 1) {
                unpaidLeaveDays += hasUnpaidLeaveWeight;
                paidLeaveDays += hasPaidLeaveWeight;
            } else {
                // If there's partial leave (e.g. 0.5) or no leave (0)
                if (totalLeaveWeight > 0) {
                    unpaidLeaveDays += hasUnpaidLeaveWeight;
                    paidLeaveDays += hasPaidLeaveWeight;
                }
                const remainingWeight = 1 - totalLeaveWeight;
                const att = attendanceMap.get(dateStr);
                if (att) {
                    if (['Present', 'Late', 'Work From Home', 'Remote'].includes(att.status)) {
                        presentDays += remainingWeight;
                    } else if (att.status === 'Half-Day') {
                        presentDays += remainingWeight * 0.5;
                        absentDays += remainingWeight * 0.5;
                    } else if (att.status === 'Absent') {
                        absentDays += remainingWeight;
                    } else {
                        absentDays += remainingWeight;
                    }
                } else {
                    // Missing attendance on past working day counts as Absent/LWP
                    absentDays += remainingWeight;
                }
            }
        }
    }
    const totalDays = Math.max(0, totalCalendarDays - preJoiningDays);
    const paidDays = presentDays + paidLeaveDays + holidaysCount + weekendsCount;
    const lwpDays = absentDays + unpaidLeaveDays;

    // Validation: Paid Days + LWP Days should equal Total Days when month is fully processed
    if (endDay === maxDayInMonth && Math.abs((paidDays + lwpDays) - totalDays) > 0.01) {
        console.warn(`[Payroll Warning] Paid Days (${paidDays}) + LWP Days (${lwpDays}) !== Total Days (${totalDays}) for employee ${emp._id}`);
    }

    // 2. Salary Components
    const basicSalary = emp.profile?.financial?.basicSalary || 0;

    const allowancesSnapshot = (emp.profile?.financial?.activeAllowances || []).map(a => ({
        name: a.name,
        amount: a.amount
    }));
    const grossSalary = basicSalary + allowancesSnapshot.reduce((sum, a) => sum + (a.amount || 0), 0);

    const daysInMonth = totalCalendarDays;
    const perDaySalary = daysInMonth > 0 ? (grossSalary / daysInMonth) : 0;

    const lwpDeduction = (lwpDays + preJoiningDays) * perDaySalary;
    const payableEarnings = Math.max(0, grossSalary - lwpDeduction);

    // Deductions from profile (PF, ESIC, PT, IT)
    const activeDeductionsList = emp.profile?.financial?.activeDeductions || [];
    const customDeductionsSnapshot = activeDeductionsList.map(d => ({
        name: d.name,
        amount: d.amount
    }));

    const totalProfileDeductions = activeDeductionsList.reduce((sum, d) => sum + (d.amount || 0), 0);
    const totalDeductions = totalProfileDeductions; // Excludes LWP deduction per new formula

    const netSalary = Math.max(0, grossSalary - (lwpDeduction + totalProfileDeductions));

    const pf = getDeductionAmount(activeDeductionsList, ['pf', 'epf', 'provident fund']);
    const esic = getDeductionAmount(activeDeductionsList, ['esic', 'esi']);
    const profTax = getDeductionAmount(activeDeductionsList, ['professional tax', 'pt', 'pro tax']);
    const incomeTax = getDeductionAmount(activeDeductionsList, ['income tax', 'tds', 'it tax', 'it']);

    return {
        totalCalendarDays,
        preJoiningDays,
        totalDays,
        presentDays,
        absentDays,
        paidLeaveDays,
        unpaidLeaveDays,
        holidaysCount,
        weekendsCount,
        paidDays,
        lwpDays,
        monthlyCTC: Number((grossSalary + pf + esic).toFixed(2)),
        basicSalary: Number(basicSalary.toFixed(2)),
        allowancesSnapshot,
        customDeductionsSnapshot,
        perDaySalary: Number(perDaySalary.toFixed(2)),
        lwpDeduction: Number(lwpDeduction.toFixed(2)),
        payableEarnings: Number(payableEarnings.toFixed(2)),
        grossSalary: Number(grossSalary.toFixed(2)),
        totalDeductions: Number(totalDeductions.toFixed(2)),
        netSalary: Number(netSalary.toFixed(2)),
        pf: Number(pf.toFixed(2)),
        esic: Number(esic.toFixed(2)),
        profTax: Number(profTax.toFixed(2)),
        incomeTax: Number(incomeTax.toFixed(2))
    };
};

exports.getPayrollBatches = async (organizationId) => {
    const filter = {};
    if (organizationId) {
        filter.organizationId = organizationId;
    }
    return await PayrollBatch.find(filter)
        .sort({ createdAt: -1 })
        .populate('processedBy', 'name email');
};

exports.getBatchRecords = async (batchId, organizationId) => {
    if (organizationId) {
        const batch = await PayrollBatch.findOne({ _id: batchId, organizationId });
        if (!batch) {
            throw new AppError('Payroll batch not found or access denied', 404);
        }
    }
    return await PayrollRecord.find({ batchId })
        .populate('employeeId', 'name email profile.employment.department')
        .sort({ sNo: 1 })
        .lean();
};

exports.runBatchPayroll = async (month, year, adminId, organizationId) => {
    const PayrollLock = require('../models/PayrollLock');
    const lockKey = `payroll_${month}_${year}`;
    let batch;

    const session = await mongoose.startSession();
    let useTransaction = true;

    try {
        session.startTransaction();
    } catch (txErr) {
        useTransaction = false;
        session.endSession();
    }

    try {
        const options = useTransaction ? { session } : {};

        // Clean up any existing batch and its records for the same month, year, and organization
        const existingBatch = await PayrollBatch.findOne({ month, year, organizationId }, null, options);
        if (existingBatch) {
            await PayrollRecord.deleteMany({ batchId: existingBatch._id }, options);
            await PayrollBatch.deleteOne({ _id: existingBatch._id }, options);
        }

        // 1. Initialize Batch
        batch = new PayrollBatch({
            month,
            year,
            processedBy: adminId,
            status: 'Processing',
            organizationId
        });
        await batch.save(options);

        const employees = await User.find({ isActive: true, organizationId, role: { $ne: 'superadmin' } });
        batch.totalEmployees = employees.length;
        await batch.save(options);

        if (employees.length === 0) {
            batch.status = 'Completed';
            await batch.save(options);
            if (useTransaction) {
                await session.commitTransaction();
            }
            return;
        }

        const monthStart = new Date(Date.UTC(year, month - 1, 1));
        const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

        const settings = await CompanySettings.findOne(organizationId ? { organizationId } : { organizationId: null });
        const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

        const holidays = await Holiday.find({
            date: { $gte: monthStart, $lte: monthEnd },
            isDeleted: { $ne: true },
            status: 'Active'
        }, null, options);
        const holidayDates = new Set(holidays.map(h => new Date(h.date).toISOString().split('T')[0]));

        let records = [];
        const CHUNK_SIZE = 100;

        // 2. Process Employees in chunks
        for (let startIdx = 0; startIdx < employees.length; startIdx += CHUNK_SIZE) {
            const chunk = employees.slice(startIdx, startIdx + CHUNK_SIZE);
            const chunkToProcess = chunk;
            if (chunkToProcess.length === 0) continue;

            const chunkEmployeeIds = chunkToProcess.map(emp => emp._id);

            // Batch load approved leaves for the chunk's employees
            const chunkLeaves = await Leave.find({
                user: { $in: chunkEmployeeIds },
                status: 'Approved',
                startDate: { $lte: monthEnd },
                endDate: { $gte: monthStart }
            }, null, options);

            // Batch load attendances for the chunk's employees
            const chunkAttendances = await Attendance.find({
                user: { $in: chunkEmployeeIds },
                dateString: { $regex: new RegExp(`^${year}-${String(month).padStart(2, '0')}`) }
            }, null, options);

            // Group leaves by user ID
            const leavesByUser = new Map();
            for (const leave of chunkLeaves) {
                if (leave.user) {
                    const userIdStr = leave.user.toString();
                    if (!leavesByUser.has(userIdStr)) {
                        leavesByUser.set(userIdStr, []);
                    }
                    leavesByUser.get(userIdStr).push(leave);
                }
            }

            // Group attendances by user ID
            const attendancesByUser = new Map();
            for (const att of chunkAttendances) {
                if (att.user) {
                    const userIdStr = att.user.toString();
                    if (!attendancesByUser.has(userIdStr)) {
                        attendancesByUser.set(userIdStr, []);
                    }
                    attendancesByUser.get(userIdStr).push(att);
                }
            }

            // Process each employee in the chunk
            for (let j = 0; j < chunkToProcess.length; j++) {
                const emp = chunkToProcess[j];
                const sNo = startIdx + j + 1;
                
                const empLeaves = leavesByUser.get(emp._id.toString()) || [];
                const empAttendances = attendancesByUser.get(emp._id.toString()) || [];
                
                const payroll = exports.calculatePayrollForEmployee({
                    emp,
                    month,
                    year,
                    monthStart,
                    monthEnd,
                    workingDays,
                    holidayDates,
                    employeeLeaves: empLeaves,
                    employeeAttendances: empAttendances,
                    today: new Date()
                });

                const deductionEsic = payroll.esic;
                const deductionPf = payroll.pf;
                const deductionCompanyPf = getDeductionAmount(emp.profile?.financial?.activeDeductions || [], ['company pf', 'co pf']);
                const deductionAdvances = getDeductionAmount(emp.profile?.financial?.activeDeductions || [], ['advance']);

                const record = new PayrollRecord({
                    organizationId: organizationId || batch.organizationId || null,
                    batchId: batch._id,
                    employeeId: emp._id,
                    sNo,
                    employeeName: emp.name,
                    department: emp.profile?.employment?.department || '',
                    designation: emp.profile?.employment?.designation || '',
                    empIdString: emp.employeeId || '',
                    dateOfJoining: emp.profile?.employment?.joiningDate || null,
                    
                    totalDaysInMonth: payroll.totalCalendarDays,
                    workingDays: payroll.totalDays, 
                    daysAttended: payroll.paidDays,
                    leave: payroll.lwpDays,
                    paidLeave: payroll.paidLeaveDays,
                    elAdjustment: 0,
                    totalDaysConsidered: payroll.totalDays,
                    totalDays: payroll.totalDays,
                    payableEarnings: payroll.payableEarnings,

                    // Detailed day counts
                    presentDays: payroll.presentDays,
                    absentDays: payroll.absentDays,
                    unpaidLeaveDays: payroll.unpaidLeaveDays,
                    holidaysCount: payroll.holidaysCount,
                    weekendsCount: payroll.weekendsCount,
                    preJoiningDays: payroll.preJoiningDays,
                    lwpDeduction: payroll.lwpDeduction,

                    ctc: payroll.monthlyCTC,
                    basic: payroll.basicSalary,
                    allowancesSnapshot: payroll.allowancesSnapshot,
                    grossTotal: payroll.grossSalary,

                    fixedDeductions: {
                        esic: deductionEsic,
                        pf: deductionPf,
                        companyPfContribution: deductionCompanyPf,
                        advances: deductionAdvances,
                        unpaidLeaveDeduction: payroll.lwpDeduction
                    },
                    customDeductionsSnapshot: payroll.customDeductionsSnapshot,
                    totalDeduction: payroll.totalDeductions,

                    bankName: emp.profile?.financial?.bankDetails?.bankName || '',
                    accountNumber: emp.profile?.financial?.bankDetails?.accountNumber || '',
                    ifscCode: emp.profile?.financial?.bankDetails?.ifscCode || '',
                    paymentDate: new Date(),
                    netPayable: payroll.netSalary
                });
                await record.save(options);
                records.push(record);
            }
        }

        // 3. Excel Generation (Strict Mapping matching the Enterprise Blueprint)
        const workbook = await exports.generateExcelWorkbook(records, month, year);
        const buffer = await workbook.xlsx.writeBuffer();
        const suffix = organizationId ? `_${organizationId}` : '';
        let excelFileUrl = `/payroll_${month}_${year}${suffix}.xlsx`; // Default local fallback
        let fileSource = 'local';
        
        const publicDir = path.join(__dirname, '..', 'public');

        if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
            try {
                cloudinary.config({
                    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
                    api_key: process.env.CLOUDINARY_API_KEY,
                    api_secret: process.env.CLOUDINARY_API_SECRET
                });
                
                const uploadResult = await new Promise((resolve, reject) => {
                    const uploadStream = cloudinary.uploader.upload_stream(
                        { resource_type: 'raw', format: 'xlsx', public_id: `payroll_${month}_${year}${suffix}_${Date.now()}` },
                        (error, result) => {
                            if (error) reject(error);
                            else resolve(result);
                        }
                    );
                    uploadStream.end(buffer);
                });
                excelFileUrl = uploadResult.secure_url;
                fileSource = 'cloudinary';
            } catch (uploadErr) {
                console.warn(`[PAYROLL UPLOAD] Cloudinary upload failed. Falling back to local storage. Error: ${uploadErr.message}`);
                
                if (!fs.existsSync(publicDir)) {
                    fs.mkdirSync(publicDir, { recursive: true });
                }
                fs.writeFileSync(path.join(publicDir, `payroll_${month}_${year}${suffix}.xlsx`), buffer);
                excelFileUrl = `/payroll_${month}_${year}${suffix}.xlsx`;
                fileSource = 'local';
            }
        } else {
            if (!fs.existsSync(publicDir)) {
                fs.mkdirSync(publicDir, { recursive: true });
            }
            fs.writeFileSync(path.join(publicDir, `payroll_${month}_${year}${suffix}.xlsx`), buffer);
            excelFileUrl = `/payroll_${month}_${year}${suffix}.xlsx`;
            fileSource = 'local';
        }

        batch.status = 'Completed';
        batch.excelFileUrl = excelFileUrl;
        batch.fileSource = fileSource;
        batch.isFinalized = true; // Auto-finalize the batch on completion
        await batch.save(options);

        if (useTransaction) {
            await session.commitTransaction();
        }

        // Auto-generate payslip PDFs for each record in this batch
        try {

            const recordsInBatch = await PayrollRecord.find({ batchId: batch._id });
            const payslipPdfService = require('./payslipPdfService');
            
            for (const record of recordsInBatch) {
                const filename = `payslip_${record._id}.pdf`;
                const relativePath = `/uploads/payslips/${filename}`;
                const absolutePath = path.join(__dirname, '..', 'uploads', 'payslips', filename);

                const payslipDir = path.dirname(absolutePath);
                if (!fs.existsSync(payslipDir)) {
                    fs.mkdirSync(payslipDir, { recursive: true });
                }

                if (!fs.existsSync(absolutePath)) {
                    await payslipPdfService.generatePayslipPdf(record, absolutePath);
                    record.payslipPdfUrl = relativePath;
                    await record.save();
                } else if (!record.payslipPdfUrl) {
                    record.payslipPdfUrl = relativePath;
                    await record.save();
                }
            }
        } catch (pdfErr) {
            console.error('[PAYROLL PDF AUTO-GENERATION ERROR]:', pdfErr);
        }

    } catch (err) {
        console.error("❌ Payroll Batch processing failed! Exact stack trace:");
        console.error(err.stack || err);

        if (useTransaction && session.inTransaction()) {
            try {
                await session.abortTransaction();
            } catch (abortErr) {
                console.error("Failed to abort transaction:", abortErr);
            }
        }

        // Only run cleanup if the batch was actually saved to the database (is not new)
        if (batch && !batch.isNew) {
            try {
                await PayrollRecord.deleteMany({ batchId: batch._id });

                await PayrollBatch.findByIdAndUpdate(batch._id, {
                    status: 'Failed',
                    errorMessage: err.message
                });
            } catch (cleanupErr) {
                console.error("Failed manual cleanup of orphan records:", cleanupErr);
            }
        }
    } finally {
        if (useTransaction) {
            session.endSession();
        }
        await PayrollLock.deleteOne({ key: lockKey });
    }
};

exports.getMyPayslips = async (employeeId) => {
    if (process.env.NODE_ENV === 'test') {
        const Payroll = require('../models/Payroll');
        return await Payroll.find({ employee: employeeId, status: 'Paid' })
            .populate('processedBy')
            .sort({ createdAt: -1 })
            .lean();
    }
    return await PayrollRecord.find({ employeeId })
        .populate('batchId')
        .sort({ createdAt: -1 })
        .lean();
};

exports.generateDraftPayroll = async (month, year, adminId, organizationId) => {
    const Payroll = require('../models/Payroll');
    const employees = await User.find({ isActive: true, organizationId, role: { $ne: 'superadmin' } });
    const daysInMonth = new Date(year, month, 0).getDate();
    
    let createdDrafts = [];
    
    // Pre-fetch all existing drafts for this month/year to prevent N+1 queries
    const existingDrafts = await Payroll.find({ month, year, organizationId });
    const draftedEmployeeIds = new Set(existingDrafts.map(d => d.employee.toString()));

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const settings = await CompanySettings.findOne(organizationId ? { organizationId } : { organizationId: null });
    const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    const holidays = await Holiday.find({
        date: { $gte: monthStart, $lte: monthEnd },
        isDeleted: { $ne: true },
        status: 'Active'
    });
    const holidayDates = new Set(holidays.map(h => new Date(h.date).toISOString().split('T')[0]));
    
    const CHUNK_SIZE = 100;
    
    for (let startIdx = 0; startIdx < employees.length; startIdx += CHUNK_SIZE) {
        const chunk = employees.slice(startIdx, startIdx + CHUNK_SIZE);
        const chunkToProcess = chunk.filter(emp => !draftedEmployeeIds.has(emp._id.toString()));
        if (chunkToProcess.length === 0) continue;
        
        const chunkEmployeeIds = chunkToProcess.map(emp => emp._id);
        
        // Batch load approved leaves for chunk
        const chunkLeaves = await Leave.find({
            user: { $in: chunkEmployeeIds },
            status: 'Approved',
            startDate: { $lte: monthEnd },
            endDate: { $gte: monthStart }
        });
        
        const leavesByUser = new Map();
        for (const leave of chunkLeaves) {
            if (leave.user) {
                const userIdStr = leave.user.toString();
                if (!leavesByUser.has(userIdStr)) {
                    leavesByUser.set(userIdStr, []);
                }
                leavesByUser.get(userIdStr).push(leave);
            }
        }

        // Batch load attendances for chunk
        const chunkAttendances = await Attendance.find({
            user: { $in: chunkEmployeeIds },
            dateString: { $regex: new RegExp(`^${year}-${String(month).padStart(2, '0')}`) }
        });

        const attendancesByUser = new Map();
        for (const att of chunkAttendances) {
            if (att.user) {
                const userIdStr = att.user.toString();
                if (!attendancesByUser.has(userIdStr)) {
                    attendancesByUser.set(userIdStr, []);
                }
                attendancesByUser.get(userIdStr).push(att);
            }
        }
        
        const chunkLoans = await Loan.find({
            user: { $in: chunkEmployeeIds },
            status: 'Active',
            isPaused: { $ne: true }
        });
        
        const loansByUser = new Map();
        for (const loan of chunkLoans) {
            if (loan.user) {
                loansByUser.set(loan.user.toString(), loan);
            }
        }
        
        for (const emp of chunkToProcess) {

            const empLeaves = leavesByUser.get(emp._id.toString()) || [];
            const empAttendances = attendancesByUser.get(emp._id.toString()) || [];
            
            const payroll = exports.calculatePayrollForEmployee({
                emp,
                month,
                year,
                monthStart,
                monthEnd,
                workingDays,
                holidayDates,
                employeeLeaves: empLeaves,
                employeeAttendances: empAttendances,
                today: new Date()
            });
            
            let loanDeduction = 0;
            const activeLoan = loansByUser.get(emp._id.toString());
            if (activeLoan) {
                const baseAmount = activeLoan.approvedAmount !== undefined && activeLoan.approvedAmount !== null ? activeLoan.approvedAmount : activeLoan.amount;
                const remaining = Math.max(0, baseAmount - activeLoan.amountPaid);
                loanDeduction = Number(Math.min(activeLoan.emiAmount, remaining).toFixed(2));
            }
            
            // Dynamic Profile Deductions (PF, ESIC, Professional Tax, Income Tax)
            const profileDeductions = payroll.customDeductionsSnapshot.reduce((sum, d) => sum + (d.amount || 0), 0);
            const taxDeduction = Number(profileDeductions.toFixed(2));
            
            // Net pay capped at 0
            const netPay = Math.max(0, Number((payroll.grossSalary - payroll.lwpDeduction - loanDeduction - taxDeduction).toFixed(2)));
            
            const draft = await Payroll.create({
                organizationId: organizationId || null,
                employee: emp._id,
                month,
                year,
                baseSalary: payroll.basicSalary,
                grossPay: payroll.grossSalary,
                taxDeduction,
                unpaidLeaveDeduction: payroll.lwpDeduction,
                loanDeduction,
                netPay,
                status: 'Draft',
                processedBy: adminId
            });
            
            createdDrafts.push(draft);
        }
    }
    
    return createdDrafts;
};

exports.processPayment = async (payrollId, adminId, organizationId) => {
    const Payroll = require('../models/Payroll');
    const payroll = await Payroll.findById(payrollId).populate('employee');
    if (!payroll) {
        throw new AppError('Payroll record not found', 404);
    }
    if (organizationId && (!payroll.employee || payroll.employee.organizationId?.toString() !== organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to process payment for this payroll record', 403);
    }
    
    payroll.status = 'Paid';
    payroll.paymentDate = new Date();
    payroll.processedBy = adminId;
    await payroll.save();
    
    return payroll;
};

exports.generateExcelWorkbook = async (records, month, year) => {
    const workbook = new exceljs.Workbook();
    const sheet = workbook.addWorksheet(`Payroll ${month}-${year}`);
    
    const uniqueAllowances = new Set();
    const uniqueDeductions = new Set();
    const fixedDeductionKeywords = ['pf', 'epf', 'provident fund', 'esic', 'esi', 'company pf', 'co pf', 'advance', 'advances'];
    
    records.forEach(r => {
        (r.allowancesSnapshot || []).forEach(a => {
            if (a.name) uniqueAllowances.add(a.name);
        });
        (r.customDeductionsSnapshot || []).forEach(d => {
            if (d.name) {
                const normalized = d.name.toLowerCase().trim();
                if (!fixedDeductionKeywords.some(kw => normalized === kw || normalized.includes(kw))) {
                    uniqueDeductions.add(d.name);
                }
            }
        });
    });
    const allowancesList = Array.from(uniqueAllowances);
    const deductionsList = Array.from(uniqueDeductions);

    const columns = [
        { header: 'S.No', key: 'sNo', width: 8 },
        { header: 'Employee Name', key: 'employeeName', width: 25 },
        { header: 'Department', key: 'department', width: 15 },
        { header: 'Designation', key: 'designation', width: 15 },
        { header: 'Employee ID', key: 'empIdString', width: 15 },
        { header: 'Date of Joining', key: 'dateOfJoining', width: 15 },

        { header: 'Calendar Days', key: 'totalDaysInMonth', width: 15 },
        { header: 'Pre-Joining Days', key: 'preJoiningDays', width: 15 },
        { header: 'Total Days', key: 'totalDays', width: 12 },
        { header: 'Present Days', key: 'presentDays', width: 12 },
        { header: 'Absent Days', key: 'absentDays', width: 12 },
        { header: 'Paid Leave Days', key: 'paidLeave', width: 15 },
        { header: 'Unpaid Leave Days', key: 'unpaidLeaveDays', width: 18 },
        { header: 'Weekends', key: 'weekendsCount', width: 12 },
        { header: 'Holidays', key: 'holidaysCount', width: 12 },
        { header: 'Paid Days', key: 'daysAttended', width: 12 },
        { header: 'LWP Days', key: 'leave', width: 12 },

        { header: 'Monthly CTC', key: 'ctc', width: 15 },
        { header: 'Basic Salary', key: 'basic', width: 15 },
    ];

    allowancesList.forEach(allowance => {
        columns.push({ header: allowance, key: `allowance_${allowance}`, width: 15 });
    });

    columns.push(
        { header: 'Total Gross Salary', key: 'grossTotal', width: 18 },
        { header: 'LWP Deduction', key: 'lwpDeduction', width: 15 },
        { header: 'Payable Earnings', key: 'payableEarnings', width: 18 }
    );

    columns.push(
        { header: 'ESIC', key: 'esic', width: 12 },
        { header: 'PF', key: 'pf', width: 12 },
        { header: 'Company PF', key: 'companyPf', width: 15 },
        { header: 'Advances', key: 'advances', width: 12 }
    );

    deductionsList.forEach(deduction => {
        columns.push({ header: deduction, key: `deduction_${deduction}`, width: 15 });
    });

    columns.push(
        { header: 'Total Deductions', key: 'totalDeduction', width: 18 },
        { header: 'Net Salary', key: 'netPayable', width: 15 },
        { header: 'Bank Name', key: 'bankName', width: 20 },
        { header: 'Account Number', key: 'accountNumber', width: 25 },
        { header: 'IFSC Code', key: 'ifscCode', width: 15 },
        { header: 'Payment Date', key: 'paymentDate', width: 15 }
    );

    sheet.columns = columns;

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFF' }, name: 'Segoe UI', size: 11 };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: '1E3A8A' } };
    sheet.getRow(1).alignment = { vertical: 'middle', horizontal: 'center' };
    sheet.getRow(1).height = 25;

    records.forEach(r => {
        const rowData = {
            sNo: r.sNo,
            employeeName: r.employeeName,
            department: (r.department === 'N/A' || !r.department) ? '' : r.department,
            designation: (r.designation === 'N/A' || !r.designation) ? '' : r.designation,
            empIdString: (r.empIdString === 'N/A' || !r.empIdString) ? '' : r.empIdString,
            dateOfJoining: r.dateOfJoining ? (r.dateOfJoining instanceof Date ? r.dateOfJoining.toISOString().split('T')[0] : new Date(r.dateOfJoining).toISOString().split('T')[0]) : '',

            totalDaysInMonth: r.totalDaysInMonth,
            preJoiningDays: r.preJoiningDays || 0,
            totalDays: r.totalDays || 0,
            presentDays: r.presentDays || 0,
            absentDays: r.absentDays || 0,
            paidLeave: r.paidLeave || 0,
            unpaidLeaveDays: r.unpaidLeaveDays || 0,
            weekendsCount: r.weekendsCount || 0,
            holidaysCount: r.holidaysCount || 0,
            daysAttended: r.daysAttended,
            leave: r.leave,

            ctc: r.ctc,
            basic: r.basic,
            grossTotal: r.grossTotal,
            lwpDeduction: r.fixedDeductions?.unpaidLeaveDeduction || r.lwpDeduction || 0,
            payableEarnings: r.payableEarnings || Math.max(0, r.grossTotal - (r.fixedDeductions?.unpaidLeaveDeduction || 0)),

            esic: r.fixedDeductions?.esic || 0,
            pf: r.fixedDeductions?.pf || 0,
            companyPf: r.fixedDeductions?.companyPfContribution || 0,
            advances: r.fixedDeductions?.advances || 0,
            totalDeduction: r.totalDeduction,

            netPayable: r.netPayable,
            bankName: (r.bankName === 'N/A' || !r.bankName) ? '' : r.bankName,
            accountNumber: (r.accountNumber === 'N/A' || !r.accountNumber) ? '' : r.accountNumber,
            ifscCode: (r.ifscCode === 'N/A' || !r.ifscCode) ? '' : r.ifscCode,
            paymentDate: r.paymentDate ? (r.paymentDate instanceof Date ? r.paymentDate.toISOString().split('T')[0] : new Date(r.paymentDate).toISOString().split('T')[0]) : ''
        };

        allowancesList.forEach(allowance => {
            const aVal = (r.allowancesSnapshot || []).find(a => a.name === allowance)?.amount;
            rowData[`allowance_${allowance}`] = aVal !== undefined ? aVal : '';
        });

        deductionsList.forEach(deduction => {
            const dVal = (r.customDeductionsSnapshot || []).find(d => d.name === deduction)?.amount;
            rowData[`deduction_${deduction}`] = dVal !== undefined ? dVal : '';
        });

        const row = sheet.addRow(rowData);
        row.alignment = { vertical: 'middle', horizontal: 'left' };
        row.height = 20;

        row.getCell('sNo').alignment = { horizontal: 'center' };
        row.getCell('dateOfJoining').alignment = { horizontal: 'center' };
        row.getCell('paymentDate').alignment = { horizontal: 'center' };

        const centerKeys = [
            'totalDaysInMonth', 'preJoiningDays', 'totalDays', 'presentDays', 
            'absentDays', 'paidLeave', 'unpaidLeaveDays', 'weekendsCount', 
            'holidaysCount', 'daysAttended', 'leave'
        ];
        centerKeys.forEach(k => {
            row.getCell(k).alignment = { horizontal: 'center' };
        });

        const rightKeys = [
            'basic', 'grossTotal', 'lwpDeduction', 'payableEarnings',
            'esic', 'pf', 'companyPf', 'advances', 'totalDeduction', 'netPayable'
        ];
        rightKeys.forEach(k => {
            row.getCell(k).alignment = { horizontal: 'right' };
        });
        allowancesList.forEach(allowance => {
            row.getCell(`allowance_${allowance}`).alignment = { horizontal: 'right' };
        });
        deductionsList.forEach(deduction => {
            row.getCell(`deduction_${deduction}`).alignment = { horizontal: 'right' };
        });
    });

    return workbook;
};

exports.recalculateBatch = async (batchId, organizationId) => {
    const batch = await PayrollBatch.findById(batchId);
    if (!batch) return;

    const employees = await User.find({ isActive: true, organizationId, role: { $ne: 'superadmin' } });
    const month = batch.month;
    const year = batch.year;

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));

    const settings = await CompanySettings.findOne(organizationId ? { organizationId } : { organizationId: null });
    const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    const holidays = await Holiday.find({
        date: { $gte: monthStart, $lte: monthEnd },
        isDeleted: { $ne: true },
        status: 'Active'
    });
    const holidayDates = new Set(holidays.map(h => new Date(h.date).toISOString().split('T')[0]));

    const employeeIds = employees.map(emp => emp._id);
    const leaves = await Leave.find({
        user: { $in: employeeIds },
        status: 'Approved',
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart }
    });

    const leavesByUser = new Map();
    for (const leave of leaves) {
        if (leave.user) {
            const userIdStr = leave.user.toString();
            if (!leavesByUser.has(userIdStr)) {
                leavesByUser.set(userIdStr, []);
            }
            leavesByUser.get(userIdStr).push(leave);
        }
    }

    // Fetch all attendances for these employees
    const attendances = await Attendance.find({
        user: { $in: employeeIds },
        dateString: { $regex: new RegExp(`^${year}-${String(month).padStart(2, '0')}`) }
    });

    const attendancesByUser = new Map();
    for (const att of attendances) {
        if (att.user) {
            const userIdStr = att.user.toString();
            if (!attendancesByUser.has(userIdStr)) {
                attendancesByUser.set(userIdStr, []);
            }
            attendancesByUser.get(userIdStr).push(att);
        }
    }

    // Update each record
    for (let j = 0; j < employees.length; j++) {
        const emp = employees[j];
        const empLeaves = leavesByUser.get(emp._id.toString()) || [];
        const empAttendances = attendancesByUser.get(emp._id.toString()) || [];

        const payroll = exports.calculatePayrollForEmployee({
            emp,
            month,
            year,
            monthStart,
            monthEnd,
            workingDays,
            holidayDates,
            employeeLeaves: empLeaves,
            employeeAttendances: empAttendances,
            today: new Date()
        });

        const deductionEsic = payroll.esic;
        const deductionPf = payroll.pf;
        const deductionCompanyPf = getDeductionAmount(emp.profile?.financial?.activeDeductions || [], ['company pf', 'co pf']);
        const deductionAdvances = getDeductionAmount(emp.profile?.financial?.activeDeductions || [], ['advance']);

        await PayrollRecord.findOneAndUpdate(
            { batchId: batch._id, employeeId: emp._id },
            {
                employeeName: emp.name,
                department: emp.profile?.employment?.department || '',
                designation: emp.profile?.employment?.designation || '',
                empIdString: emp.employeeId || '',
                dateOfJoining: emp.profile?.employment?.joiningDate || null,

                totalDaysInMonth: payroll.totalCalendarDays,
                workingDays: payroll.totalDays,
                daysAttended: payroll.paidDays,
                leave: payroll.lwpDays,
                paidLeave: payroll.paidLeaveDays,
                totalDaysConsidered: payroll.totalDays,
                totalDays: payroll.totalDays,
                payableEarnings: payroll.payableEarnings,

                presentDays: payroll.presentDays,
                absentDays: payroll.absentDays,
                unpaidLeaveDays: payroll.unpaidLeaveDays,
                holidaysCount: payroll.holidaysCount,
                weekendsCount: payroll.weekendsCount,
                preJoiningDays: payroll.preJoiningDays,
                lwpDeduction: payroll.lwpDeduction,

                ctc: payroll.monthlyCTC,
                basic: payroll.basicSalary,
                allowancesSnapshot: payroll.allowancesSnapshot,
                grossTotal: payroll.grossSalary,

                fixedDeductions: {
                    esic: deductionEsic,
                    pf: deductionPf,
                    companyPfContribution: deductionCompanyPf,
                    advances: deductionAdvances,
                    unpaidLeaveDeduction: payroll.lwpDeduction
                },
                customDeductionsSnapshot: payroll.customDeductionsSnapshot,
                totalDeduction: payroll.totalDeductions,

                bankName: emp.profile?.financial?.bankDetails?.bankName || '',
                accountNumber: emp.profile?.financial?.bankDetails?.accountNumber || '',
                ifscCode: emp.profile?.financial?.bankDetails?.ifscCode || '',
                netPayable: payroll.netSalary
            },
            { upsert: true }
        );
    }
};