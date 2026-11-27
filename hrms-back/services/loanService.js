const mongoose = require('mongoose');
const Loan = require('../models/Loan');
const AppError = require('../utils/AppError');

/**
 * Calculates the exact monthly EMI based on Principal, Interest Rate, and Tenure.
 */
const calculateEMI = (amount, interestRate, tenureMonths) => {
    if (!interestRate || interestRate === 0) {
        return amount / tenureMonths; // Zero-interest advance
    }

    const principal = amount;
    const monthlyRate = interestRate / 12 / 100;
    const term = tenureMonths;

    // Standard EMI Math: P * r * (1 + r)^n / ((1 + r)^n - 1)
    const emi = (principal * monthlyRate * Math.pow(1 + monthlyRate, term)) / (Math.pow(1 + monthlyRate, term) - 1);
    
    // Return rounded to 2 decimal places using Number.EPSILON for floating-point safety
    return Math.round((emi + Number.EPSILON) * 100) / 100;
};

/**
 * Fetches dashboard data dynamically with filtering, search, and pagination.
 */
exports.getDashboardData = async (userId, role, params = {}, organizationId) => {
    const isAdminOrHR = ['admin', 'hr', 'superadmin'].includes(role.toLowerCase());
    
    // FLAT ALIGNMENT: Mongoose schema uses root-level 'user'
    let query = {};
    let orgUserIds = [];
    if (isAdminOrHR) {
        if (organizationId) {
            const User = require('../models/User');
            orgUserIds = await User.find({ organizationId }).distinct('_id');
            query = { user: { $in: orgUserIds } };
        } else {
            query = {};
        }
    } else {
        query = { user: userId };
    }
    
    const { page = 1, limit = 10, search = '', status = 'All', type = 'All' } = params;
    
    // 1. Status Filter
    if (status && status !== 'All') {
        query.status = status;
    }
    
    // 2. Loan Type Filter (Map frontend enums to DB schema values)
    if (type && type !== 'All') {
        let typeFilter = type;
        if (type.toLowerCase() === 'advance') typeFilter = 'Salary Advance';
        else if (type.toLowerCase() === 'personal') typeFilter = 'Personal Loan';
        else if (type.toLowerCase() === 'medical') typeFilter = 'Medical Emergency';
        query.loanType = typeFilter;
    }
    
    // 3. Search Filter (by Employee Name, Employee ID or Loan ID)
    if (search) {
        let cleanSearch = search.trim();
        if (cleanSearch.startsWith('#')) {
            cleanSearch = cleanSearch.substring(1);
        }
        
        const User = require('../models/User');
        const userQuery = {
            $or: [
                { name: { $regex: search, $options: 'i' } },
                { employeeId: { $regex: search, $options: 'i' } }
            ]
        };
        if (organizationId) {
            userQuery.organizationId = organizationId;
        }
        const matchingUsers = await User.find(userQuery).select('_id');
        
        const userIds = matchingUsers.map(u => u._id);
        const searchConditions = [];
        
        if (userIds.length > 0) {
            searchConditions.push({ user: { $in: userIds } });
        }
        
        if (mongoose.Types.ObjectId.isValid(cleanSearch)) {
            searchConditions.push({ _id: cleanSearch });
        }
        
        if (searchConditions.length > 0) {
            if (query.user) {
                query.$and = [
                    { user: query.user },
                    { $or: searchConditions }
                ];
                delete query.user;
            } else {
                query.$or = searchConditions;
            }
        } else {
            // Return empty if search finds nothing
            query.user = new mongoose.Types.ObjectId();
        }
    }
    
    // 4. Calculate Stats on entire non-filtered list matching base user authorization
    const statsQuery = isAdminOrHR ? (organizationId ? { user: { $in: orgUserIds } } : {}) : { user: userId };
    const allRecordsForStats = await Loan.find(statsQuery).lean();
    
    let stats = null;
    if (isAdminOrHR) {
        let activeLoans = 0, pendingRequests = 0, totalDisbursed = 0, monthlyRecovery = 0;
        
        allRecordsForStats.forEach(rec => {
            const status = rec.status;
            
            if (status === 'Active') {
                activeLoans++;
                const finalAmt = rec.approvedAmount !== undefined && rec.approvedAmount !== null ? rec.approvedAmount : (rec.amount || 0);
                totalDisbursed += finalAmt;
                monthlyRecovery += (rec.emiAmount || 0);
            }
            if (status === 'Pending') pendingRequests++;
        });
        
        stats = { activeLoans, pendingRequests, totalDisbursed, monthlyRecovery };
    }
    
    // 5. Query records with pagination
    const totalCount = await Loan.countDocuments(query);
    const records = await Loan.find(query)
        .populate('user', 'name employeeId profile.department')
        .populate('approvedBy', 'name email')
        .populate('processedBy', 'name email')
        .sort({ createdAt: -1 })
        .skip((Number(page) - 1) * Number(limit))
        .limit(Number(limit))
        .lean();
        
    return { stats, records, totalCount };
};

/**
 * Safely creates a loan request, preventing mass-assignment attacks.
 */
exports.applyForLoan = async (userId, payload) => {
    const { loanType, amount, tenure, deductionStartMonth, reason } = payload;
    
    if (!loanType || !amount || !tenure || !deductionStartMonth || !reason) {
        throw new AppError('loanType, amount, tenure, deductionStartMonth, and reason are required', 400);
    }

    const mappedType = 
        loanType === 'advance' ? 'Salary Advance' :
        loanType === 'personal' ? 'Personal Loan' :
        loanType === 'medical' ? 'Medical Emergency' :
        loanType;

    const newLoan = await Loan.create({
        user: userId,
        loanType: mappedType,
        amount: Number(amount),
        tenure: Number(tenure),
        deductionStartMonth,
        reason
    });
    
    return newLoan;
};

/**
 * Admin/HR workflow for approving or rejecting a loan.
 */
exports.reviewLoan = async (loanId, reviewerId, action, payload, organizationId) => {
    const loan = await Loan.findById(loanId).populate('user');
    if (!loan) throw new AppError('Loan request not found', 404);
    
    if (organizationId && (!loan.user || !loan.user.organizationId || loan.user.organizationId.toString() !== organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to review this loan request', 403);
    }
    
    if (loan.status !== 'Pending') {
        throw new AppError(`Loan is already ${loan.status}`, 400);
    }
    
    const approvedAmount = payload.approvedAmount !== undefined ? Number(payload.approvedAmount) : loan.amount;
    const interestRate = payload.interestRate !== undefined ? Number(payload.interestRate) : loan.interestRate;
    const remarks = payload.remarks || '';

    if (action === 'approve' || payload.status === 'Active' || payload.status === 'Approved') {
        loan.status = 'Active';
        loan.approvedAmount = approvedAmount;
        loan.interestRate = interestRate;
        loan.remarks = remarks;
        loan.processedBy = reviewerId;
        loan.processedAt = new Date();
    } else if (action === 'reject' || payload.status === 'Rejected') {
        loan.status = 'Rejected';
        loan.rejectionReason = remarks || payload.rejectionReason || 'Rejected by HR';
        loan.remarks = remarks;
        loan.processedBy = reviewerId;
        loan.processedAt = new Date();
    } else {
        throw new AppError('Invalid review action', 400);
    }
    
    loan.approvedBy = reviewerId;
    loan.approvedAt = new Date();
    
    await loan.save();
    return loan;
};

/**
 * Employee cancels their own pending loan request.
 */
exports.cancelLoan = async (loanId, userId) => {
    const loan = await Loan.findById(loanId).populate('user');
    if (!loan) throw new AppError('Loan request not found', 404);
    
    if (loan.user?._id?.toString() !== userId.toString()) {
        throw new AppError('Access Denied: You can only cancel your own loan requests', 403);
    }
    
    if (loan.status !== 'Pending') {
        throw new AppError('Only pending loan requests can be cancelled', 400);
    }
    
    loan.status = 'Rejected';
    loan.rejectionReason = 'Cancelled by applicant';
    loan.remarks = 'Cancelled by applicant';
    
    await loan.save();
    return loan;
};

/**
 * Foreclose an active loan.
 */
exports.forecloseLoan = async (loanId, reviewerId, organizationId) => {
    const loan = await Loan.findById(loanId).populate('user');
    if (!loan) throw new AppError('Loan not found', 404);
    
    if (organizationId && (!loan.user || !loan.user.organizationId || loan.user.organizationId.toString() !== organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to foreclose this loan', 403);
    }
    
    if (loan.status !== 'Active') {
        throw new AppError('Only active loans can be foreclosed', 400);
    }
    
    const finalAmount = loan.approvedAmount !== undefined && loan.approvedAmount !== null ? loan.approvedAmount : loan.amount;
    loan.status = 'Completed';
    loan.amountPaid = finalAmount;
    
    const timestamp = new Date().toLocaleDateString();
    loan.remarks = `[Foreclosed on ${timestamp}] ${loan.remarks || ''}`.substring(0, 500);
    loan.approvedBy = reviewerId;
    
    await loan.save();
    return loan;
};

/**
 * Toggles the pause/hold status of EMI payments.
 */
exports.togglePauseEmi = async (loanId, isPaused, reviewerId, organizationId) => {
    const loan = await Loan.findById(loanId).populate('user');
    if (!loan) throw new AppError('Loan not found', 404);
    
    if (organizationId && (!loan.user || !loan.user.organizationId || loan.user.organizationId.toString() !== organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to toggle pause on this loan', 403);
    }
    
    if (loan.status !== 'Active') {
        throw new AppError('EMI pause/hold can only be toggled on active loans', 400);
    }
    
    loan.isPaused = !!isPaused;
    
    const actionLabel = isPaused ? 'PAUSED' : 'RESUMED';
    const timestamp = new Date().toLocaleDateString();
    loan.remarks = `[EMI ${actionLabel} on ${timestamp}] ${loan.remarks || ''}`.substring(0, 500);
    loan.approvedBy = reviewerId;
    
    await loan.save();
    return loan;
};