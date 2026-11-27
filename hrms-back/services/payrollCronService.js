const cron = require('node-cron');
const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const Loan = require('../models/Loan');
const DailyPayrollAccrual = require('../models/DailyPayrollAccrual');
const CompanySettings = require('../models/CompanySettings');
const Holiday = require('../models/Holiday');
const payrollService = require('./payrollService');

/**
 * Calculates and upserts the DailyPayrollAccrual record for a specific employee.
 */
const calculateEmployeeAccrual = async (emp, month, year, today) => {
    const upToDate = today.getDate(); // Calendar days elapsed up to today in current month
    
    if (upToDate <= 0) {
        // Month has just started, accrual is zero
        await DailyPayrollAccrual.findOneAndUpdate(
            { employee: emp._id, month, year },
            {
                organizationId: emp.organizationId || null,
                daysConsidered: 0,
                daysAttended: 0,
                lwpDays: 0,
                loanDeduction: 0,
                accruedGross: 0,
                accruedAllowances: 0,
                accruedDeductions: 0,
                accruedNetPay: 0,
                lastCalculatedDate: today,
                totalCalendarDays: 0,
                workingDaysCount: 0,
                presentDays: 0,
                absentDays: 0,
                paidLeaveDays: 0,
                unpaidLeaveDays: 0,
                holidaysCount: 0,
                weekendsCount: 0,
                paidDays: 0,
                preJoiningDays: 0,
                monthlyCTC: 0,
                basicSalary: 0,
                lwpDeduction: 0,
                allowancesSnapshot: [],
                customDeductionsSnapshot: []
            },
            { upsert: true, returnDocument: 'after' }
        );
        return;
    }

    const monthStart = new Date(Date.UTC(year, month - 1, 1));
    const monthEnd = new Date(Date.UTC(year, month - 1, upToDate, 23, 59, 59, 999));

    const settings = await CompanySettings.findOne(emp.organizationId ? { organizationId: emp.organizationId } : { organizationId: null });
    const workingDays = settings?.attendance?.workingDays || ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];

    const holidays = await Holiday.find({
        date: { $gte: monthStart, $lte: monthEnd },
        isDeleted: { $ne: true },
        status: 'Active'
    });
    const holidayDates = new Set(holidays.map(h => new Date(h.date).toISOString().split('T')[0]));

    const empLeaves = await Leave.find({
        user: emp._id,
        status: 'Approved',
        startDate: { $lte: monthEnd },
        endDate: { $gte: monthStart }
    });

    const dateStrPrefix = `${year}-${String(month).padStart(2, '0')}`;
    const attendances = await Attendance.find({
        user: emp._id,
        dateString: { $regex: new RegExp(`^${dateStrPrefix}`) }
    });

    const payroll = payrollService.calculatePayrollForEmployee({
        emp,
        month,
        year,
        monthStart,
        monthEnd,
        workingDays,
        holidayDates,
        employeeLeaves: empLeaves,
        employeeAttendances: attendances,
        today
    });

    // TEMPORARILY DISABLED LOAN LOGIC (GHOSTED)
    let loanDeduction = 0;

    // Upsert into DailyPayrollAccrual
    await DailyPayrollAccrual.findOneAndUpdate(
        { employee: emp._id, month, year },
        {
            organizationId: emp.organizationId || null,
            daysConsidered: upToDate,
            daysAttended: payroll.paidDays,
            lwpDays: payroll.lwpDays,
            loanDeduction: Number(loanDeduction.toFixed(2)),
            accruedGross: payroll.grossSalary,
            accruedAllowances: payroll.allowancesSnapshot.reduce((sum, a) => sum + (a.amount || 0), 0),
            accruedDeductions: payroll.totalDeductions,
            accruedNetPay: payroll.netSalary,
            lastCalculatedDate: today,

            // New detailed day counts and breakdowns
            totalCalendarDays: payroll.totalCalendarDays,
            workingDaysCount: payroll.totalDays,
            presentDays: payroll.presentDays,
            absentDays: payroll.absentDays,
            paidLeaveDays: payroll.paidLeaveDays,
            unpaidLeaveDays: payroll.unpaidLeaveDays,
            holidaysCount: payroll.holidaysCount,
            weekendsCount: payroll.weekendsCount,
            paidDays: payroll.paidDays,
            preJoiningDays: payroll.preJoiningDays,
            monthlyCTC: payroll.monthlyCTC,
            basicSalary: payroll.basicSalary,
            lwpDeduction: payroll.lwpDeduction,
            allowancesSnapshot: payroll.allowancesSnapshot,
            customDeductionsSnapshot: payroll.customDeductionsSnapshot,
            totalDays: payroll.totalDays,
            payableEarnings: payroll.payableEarnings
        },
        { upsert: true, returnDocument: 'after' }
    );
};

/**
 * Runs calculations for all active employees for the current month.
 */
const runCalculations = async () => {
    const today = new Date();
    const month = today.getMonth() + 1;
    const year = today.getFullYear();
    const day = today.getDate();
    
    const PayrollLock = require('../models/PayrollLock');
    const lockKey = `cron_accrual_${year}_${month}_${day}`;
    
    try {
        await PayrollLock.create({ key: lockKey });
    } catch (err) {
        if (err.code === 11000) {
            console.log(`[PAYROLL CRON] Nightly rolling accrual calculations already running or completed for today.`);
            return;
        }
        console.error('[PAYROLL CRON] Failed to acquire lock:', err);
        return;
    }
    
    console.log(`[PAYROLL CRON] Starting nightly rolling accrual calculation for ${month}/${year} at ${today.toISOString()}`);
    
    try {
        const employees = await User.find({ isActive: true, role: { $ne: 'superadmin' } });

        // Clean up orphaned records from deleted/stale users
        const activeUserIds = employees.map(e => e._id);
        await DailyPayrollAccrual.deleteMany({
            month,
            year,
            employee: { $nin: activeUserIds }
        });

        for (const emp of employees) {
            await calculateEmployeeAccrual(emp, month, year, today);
        }
        console.log(`[PAYROLL CRON] Successfully accrued payroll for ${employees.length} employees.`);
    } catch (err) {
        console.error('[PAYROLL CRON] Error executing nightly accrual:', err);
        try {
            await PayrollLock.deleteOne({ key: lockKey });
        } catch (cleanupErr) {
            console.error('[PAYROLL CRON] Failed to release lock on error:', cleanupErr);
        }
    }
};

/**
 * Automatically generates month-end payroll batch and excel reports for all active organizations.
 */
const runMonthlyPayrollAuto = async () => {
    const today = new Date();
    
    // Check if today is the last day of the month
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const isLastDay = tomorrow.getMonth() !== today.getMonth();
    
    if (!isLastDay) {
        console.log(`[PAYROLL MONTHLY CRON] Skipping automatic payroll generation: today is not the last day of the month.`);
        return;
    }
    
    const month = today.getMonth() + 1;
    const year = today.getFullYear();
    console.log(`[PAYROLL MONTHLY CRON] Starting automatic month-end payroll generation for ${month}/${year}...`);
    
    try {
        const PayrollBatch = require('../models/PayrollBatch');
        const PayrollRecord = require('../models/PayrollRecord');
        const PayrollLock = require('../models/PayrollLock');

        // Find all active employees to get all unique organizations
        const activeUsers = await User.find({ isActive: true, role: { $ne: 'superadmin' } });
        const orgIds = [...new Set(activeUsers.map(u => u.organizationId ? u.organizationId.toString() : null))];
        
        for (const orgId of orgIds) {
            // Find an HR, Admin, or Super Admin user to associate as processedBy
            let adminUser = await User.findOne({ organizationId: orgId, role: { $in: ['admin', 'hr', 'superadmin'] } });
            if (!adminUser) {
                adminUser = await User.findOne({ organizationId: orgId });
            }
            if (!adminUser) {
                console.log(`[PAYROLL MONTHLY CRON] No active user found for organization ${orgId || 'default'}. Skipping...`);
                continue;
            }
            
            console.log(`[PAYROLL MONTHLY CRON] Running payroll for organization ${orgId || 'default'} (processed by: ${adminUser.name})...`);
            
            // Delete existing batch and records for clean recalculation
            const existingBatch = await PayrollBatch.findOne({ month, year, organizationId: orgId });
            if (existingBatch) {
                await PayrollRecord.deleteMany({ batchId: existingBatch._id });
                await PayrollBatch.deleteOne({ _id: existingBatch._id });
            }
            
            // Delete lock key in case it was left over
            const lockKey = `payroll_${month}_${year}`;
            await PayrollLock.deleteOne({ key: lockKey });
            
            await payrollService.runBatchPayroll(month, year, adminUser._id, orgId);
        }
        console.log(`[PAYROLL MONTHLY CRON] Automatic month-end payroll generation completed successfully.`);
    } catch (err) {
        console.error('[PAYROLL MONTHLY CRON] Error executing automatic month-end payroll:', err);
    }
};

/**
 * Service initialization
 */
const init = () => {
    // Schedule cron job to run every night at 00:01 (Midnight)
    cron.schedule('1 0 * * *', async () => {
        await runCalculations();
    });
    console.log('[PAYROLL CRON] Nightly payroll rolling accrual cron job initialized successfully.');
    
    // Schedule cron job to run daily at 23:59 (11:59 PM) to check for month end auto payroll
    cron.schedule('59 23 * * *', async () => {
        await runMonthlyPayrollAuto();
    });
    console.log('[PAYROLL CRON] Daily month-end auto-finalization cron job (11:59 PM) initialized successfully.');

    // Proactively run immediately on startup in dev environments to populate initial rolling data
    if (process.env.NODE_ENV === 'development') {
        setTimeout(async () => {
            console.log('[PAYROLL CRON] Executing initial startup calculations...');
            await runCalculations();
        }, 3000);
    }
};

module.exports = {
    init,
    runCalculations,
    calculateEmployeeAccrual,
    runMonthlyPayrollAuto
};
