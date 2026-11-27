const ProfileUpdateRequest = require('../models/ProfileUpdateRequest');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const User = require('../models/User');

const getModifiedPaths = (changes) => {
    const paths = [];
    if (!changes) return paths;

    if (changes.name !== undefined) paths.push('name');
    
    const personal = changes.profile?.personal || {};
    if (personal.fathersName !== undefined) paths.push('profile.personal.fathersName');
    if (personal.dob !== undefined) paths.push('profile.personal.dob');
    if (personal.phone !== undefined) paths.push('profile.personal.phone');
    if (personal.alternatePhone !== undefined) paths.push('profile.personal.alternatePhone');
    
    const address = personal.address || {};
    if (address.addressLine1 !== undefined) paths.push('profile.personal.address.addressLine1');
    if (address.addressLine2 !== undefined) paths.push('profile.personal.address.addressLine2');
    if (address.city !== undefined) paths.push('profile.personal.address.city');
    if (address.state !== undefined) paths.push('profile.personal.address.state');
    if (address.country !== undefined) paths.push('profile.personal.address.country');
    if (address.postalCode !== undefined) paths.push('profile.personal.address.postalCode');
    if (address.landmark !== undefined) paths.push('profile.personal.address.landmark');
    if (address.district !== undefined) paths.push('profile.personal.address.district');

    const bank = changes.profile?.financial?.bankDetails || {};
    if (bank.bankName !== undefined) paths.push('profile.financial.bankDetails.bankName');
    if (bank.accountName !== undefined) paths.push('profile.financial.bankDetails.accountName');
    if (bank.accountNumber !== undefined) paths.push('profile.financial.bankDetails.accountNumber');
    if (bank.ifscCode !== undefined) paths.push('profile.financial.bankDetails.ifscCode');
    if (bank.branch !== undefined) paths.push('profile.financial.bankDetails.branch');
    if (bank.accountType !== undefined) paths.push('profile.financial.bankDetails.accountType');
    if (bank.cancelledCheque !== undefined) paths.push('profile.financial.bankDetails.cancelledCheque');

    return paths;
};

exports.submitRequest = asyncHandler(async (req, res, next) => {
    const newPaths = getModifiedPaths(req.body.requestedChanges);
    
    // Find all pending requests
    const pendingRequests = await ProfileUpdateRequest.find({ user: req.user.id, status: 'Pending' });
    for (const pending of pendingRequests) {
        const pendingPaths = getModifiedPaths(pending.requestedChanges);
        const intersection = newPaths.filter(p => pendingPaths.includes(p));
        if (intersection.length > 0) {
            return res.status(400).json({
                success: false,
                message: `You already have a pending request for the following field(s): ${intersection.join(', ')}. Please wait for HR approval.`
            });
        }
    }

    const request = await ProfileUpdateRequest.create({
        user: req.user.id,
        organizationId: req.user.organizationId,
        requestedChanges: req.body.requestedChanges
    });

    // Notify HR/Admin
    if (req.user.organizationId) {
        try {
            const notificationService = require('../services/notificationService');
            await notificationService.sendNotification({
                orgId: req.user.organizationId,
                title: 'Profile Update Request',
                message: `${req.user.name} has requested a profile update.`,
                type: 'PROFILE_UPDATE_REQUEST',
                link: '/employees'
            });
        } catch (err) {
            console.error('Failed to send HR notification:', err);
        }
    }

    res.status(201).json({
        success: true,
        message: 'Profile update request submitted successfully and is awaiting HR approval.',
        data: request
    });
});

exports.getMyRequests = asyncHandler(async (req, res, next) => {
    const requests = await ProfileUpdateRequest.find({ user: req.user.id })
        .sort({ createdAt: -1 });
    res.status(200).json({
        success: true,
        data: requests
    });
});

exports.getAllRequests = asyncHandler(async (req, res, next) => {
    const filter = {};
    if (req.user.organizationId) {
        filter.organizationId = req.user.organizationId;
    }

    const requests = await ProfileUpdateRequest.find(filter)
        .populate('user', 'name email employeeId role profile.avatar')
        .sort({ createdAt: -1 });

    res.status(200).json({
        success: true,
        data: requests
    });
});

exports.reviewRequest = asyncHandler(async (req, res, next) => {
    const { status, rejectionReason } = req.body;
    if (!['Approved', 'Rejected'].includes(status)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid status. Must be Approved or Rejected'
        });
    }

    const request = await ProfileUpdateRequest.findById(req.params.id);
    if (!request) {
        return res.status(404).json({
            success: false,
            message: 'Profile update request not found'
        });
    }

    if (request.status !== 'Pending') {
        return res.status(400).json({
            success: false,
            message: 'This request has already been reviewed'
        });
    }

    request.status = status;
    request.reviewedBy = req.user.id;
    request.reviewedAt = new Date();
    if (status === 'Rejected') {
        request.rejectionReason = rejectionReason || '';
    }

    await request.save();

    // If approved, update the employee's profile
    if (status === 'Approved') {
        const userToUpdate = await User.findById(request.user);
        if (userToUpdate) {
            const changes = request.requestedChanges;

            // Apply Full Name
            if (changes.name) userToUpdate.name = changes.name;

            // Apply Personal Details
            if (changes.profile && changes.profile.personal) {
                if (!userToUpdate.profile) userToUpdate.profile = {};
                if (!userToUpdate.profile.personal) userToUpdate.profile.personal = {};

                const cp = changes.profile.personal;
                if (cp.phone !== undefined) userToUpdate.profile.personal.phone = cp.phone;
                if (cp.phoneCountryCode !== undefined) userToUpdate.profile.personal.phoneCountryCode = cp.phoneCountryCode;
                if (cp.alternatePhone !== undefined) userToUpdate.profile.personal.alternatePhone = cp.alternatePhone;
                if (cp.fathersName !== undefined) userToUpdate.profile.personal.fathersName = cp.fathersName;
                if (cp.dob !== undefined) userToUpdate.profile.personal.dob = cp.dob;

                if (cp.address !== undefined) {
                    if (!userToUpdate.profile.personal.address || typeof userToUpdate.profile.personal.address === 'string') {
                        userToUpdate.profile.personal.address = {};
                    }
                    Object.assign(userToUpdate.profile.personal.address, cp.address);
                }
            }
            // Apply Bank Details
            if (changes.profile && changes.profile.financial && changes.profile.financial.bankDetails) {
                if (!userToUpdate.profile) userToUpdate.profile = {};
                if (!userToUpdate.profile.financial) userToUpdate.profile.financial = {};
                if (!userToUpdate.profile.financial.bankDetails) {
                    userToUpdate.profile.financial.bankDetails = {};
                }

                const cbd = changes.profile.financial.bankDetails;
                if (cbd.bankName !== undefined) userToUpdate.profile.financial.bankDetails.bankName = cbd.bankName;
                if (cbd.accountName !== undefined) userToUpdate.profile.financial.bankDetails.accountName = cbd.accountName;
                if (cbd.accountNumber !== undefined) userToUpdate.profile.financial.bankDetails.accountNumber = cbd.accountNumber;
                if (cbd.ifscCode !== undefined) userToUpdate.profile.financial.bankDetails.ifscCode = cbd.ifscCode;
                if (cbd.branch !== undefined) userToUpdate.profile.financial.bankDetails.branch = cbd.branch;
                if (cbd.accountType !== undefined) userToUpdate.profile.financial.bankDetails.accountType = cbd.accountType;
                if (cbd.cancelledCheque !== undefined) userToUpdate.profile.financial.bankDetails.cancelledCheque = cbd.cancelledCheque;

                userToUpdate.profile.financial.bankDetails.status = 'Verified';
            }

            await userToUpdate.save();
        }
    }

    // Notify Employee
    try {
        const notificationService = require('../services/notificationService');
        await notificationService.sendNotification({
            userId: request.user,
            orgId: req.user.organizationId,
            title: `Profile Update Request ${status}`,
            message: status === 'Approved'
                ? 'Your profile has been successfully updated.'
                : `Your request was rejected by HR. Reason: ${rejectionReason || 'Verification failed.'}`,
            type: `PROFILE_UPDATE_${status.toUpperCase()}`,
            link: '/profile'
        });
    } catch (err) {
        console.error('Failed to send notification to employee:', err);
    }

    res.status(200).json({
        success: true,
        message: `Request successfully ${status.toLowerCase()}`,
        data: request
    });
});
