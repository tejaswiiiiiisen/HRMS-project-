const User = require('../models/User');
const PastEmployee = require('../models/PastEmployee');
const AppError = require('../utils/AppError');

/**
 * Fetches all employees using an optimized aggregation pipeline for the data table.
 */
exports.getEmployees = async (user, queryParams) => {
    const page = parseInt(queryParams.page) || 1;
    const limit = parseInt(queryParams.limit) || 10;
    const skip = (page - 1) * limit;
    const { search, department, role, status } = queryParams;

    // 1. Employee Self-View
    if (user.role === 'employee') {
        const singleUser = await User.findById(user.id).select('-password');
        return {
            employees: [singleUser],
            pagination: { currentPage: 1, totalPages: 1, totalEntries: 1, entriesPerPage: limit }
        };
    }

    // 1.5 Special Filter: Past Employees (Visible to Admin only)
    if (status === 'past') {
        if (user.role !== 'admin') {
            return {
                employees: [],
                pagination: { currentPage: 1, totalPages: 1, totalEntries: 0, entriesPerPage: limit }
            };
        }

        const matchStage = {};
        if (user.organizationId) {
            const mongoose = require('mongoose');
            const orgIdStr = user.organizationId.toString();
            let orgIdObj = null;
            try {
                orgIdObj = new mongoose.Types.ObjectId(orgIdStr);
            } catch (e) {}
            matchStage.organizationId = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : orgIdStr;
        }
        if (department) matchStage['profile.employment.department'] = department;
        if (role) matchStage.role = role;
        if (search) {
            matchStage.$or = [
                { name: { $regex: search, $options: 'i' } },
                { email: { $regex: search, $options: 'i' } },
                { employeeId: { $regex: search, $options: 'i' } }
            ];
        }

        const result = await PastEmployee.aggregate([
            { $match: matchStage },
            { 
                $facet: {
                    data: [
                        { $sort: { createdAt: -1 } },
                        { $skip: skip },
                        { $limit: limit }
                    ],
                    metadata: [{ $count: 'total' }]
                }
            }
        ]);

        const employees = result[0].data.map(emp => ({
            ...emp,
            id: emp._id,
            isPast: true
        }));
        const totalEntries = result[0].metadata.length > 0 ? result[0].metadata[0].total : 0;

        return {
            employees,
            pagination: { currentPage: page, totalPages: Math.ceil(totalEntries / limit), totalEntries, entriesPerPage: limit }
        };
    }

    // 2. Admin/HR/Manager Table View
    const matchStage = {};
    if (user.organizationId) {
        const mongoose = require('mongoose');
        const orgIdStr = user.organizationId.toString();
        let orgIdObj = null;
        try {
            orgIdObj = new mongoose.Types.ObjectId(orgIdStr);
        } catch (e) {}
        matchStage.organizationId = orgIdObj ? { $in: [orgIdStr, orgIdObj] } : orgIdStr;
    }

    if (status === 'active') {
        matchStage.isActive = true;
        matchStage.hasLoggedIn = true;
    } else if (status === 'pending') {
        matchStage.isActive = true;
        matchStage.hasLoggedIn = { $ne: true };
    } else if (status === 'false' || status === 'inactive') {
        matchStage.isActive = false;
    } else if (status === 'true') {
        matchStage.isActive = true;
    } else {
        matchStage.isActive = true;
    }

    if (department) matchStage['profile.employment.department'] = department;
    
    if (role) {
        if (user.role !== 'superadmin' && role.toLowerCase() === 'superadmin') {
            matchStage.role = { $ne: 'superadmin' };
        } else {
            matchStage.role = role;
        }
    } else if (user.role !== 'superadmin') {
        matchStage.role = { $ne: 'superadmin' };
    }

    if (search) {
        matchStage.$or = [
            { name: { $regex: search, $options: 'i' } },
            { email: { $regex: search, $options: 'i' } },
            { employeeId: { $regex: search, $options: 'i' } }
        ];
    }

    const result = await User.aggregate([
        { $match: matchStage },
        { 
            $facet: {
                data: [
                    { $sort: { createdAt: -1 } },
                    { $skip: skip },
                    { $limit: limit },
                    { $project: { password: 0, 'profile.settings': 0 } } 
                ],
                metadata: [{ $count: 'total' }]
            }
        }
    ]);

    const employees = result[0].data;
    const totalEntries = result[0].metadata.length > 0 ? result[0].metadata[0].total : 0;

    const { getOrgLimitDetails } = require('../utils/orgLimit');
    const limitDetails = await getOrgLimitDetails(user.organizationId);

    return {
        employees,
        pagination: { currentPage: page, totalPages: Math.ceil(totalEntries / limit), totalEntries, entriesPerPage: limit },
        ...limitDetails
    };
};

/**
 * Fetches a single employee profile.
 */
exports.getEmployeeById = async (targetId, requestingUser) => {
    if (!mongoose.Types.ObjectId.isValid(targetId)) {
        throw new AppError('Invalid employee ID', 400);
    }
    const userRole = requestingUser.role?.toLowerCase();
    if (userRole === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: You can only view your own profile', 403);
    }

    let user = await User.findById(targetId).select('-password').populate('profile.employment.reportingManager', 'name email employeeId role');
    if (!user && ['admin', 'hr', 'superadmin'].includes(userRole)) {
        const past = await PastEmployee.findById(targetId).lean();
        if (past) {
            user = { ...past, id: past._id, isPast: true };
        }
    }
    if (!user) throw new AppError('Employee not found', 404);

    if (requestingUser.organizationId && (!user.organizationId || user.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    // Add companyName to profile.employment for existing users if missing
    if (user && user._id && user.organizationId && !user.isPast) {
        if (!user.profile) user.profile = {};
        if (!user.profile.employment) user.profile.employment = {};
        if (!user.profile.employment.companyName) {
            const Company = require('../models/Company');
            const company = await Company.findById(user.organizationId).lean();
            if (company) {
                user.profile.employment.companyName = company.companyName;
                await User.updateOne(
                    { _id: user._id },
                    { $set: { 'profile.employment.companyName': company.companyName } }
                );
            } else {
                const Customer = require('../models/Customer');
                const customer = await Customer.findById(user.organizationId).lean();
                if (customer) {
                    user.profile.employment.companyName = customer.companyName;
                    await User.updateOne(
                        { _id: user._id },
                        { $set: { 'profile.employment.companyName': customer.companyName } }
                    );
                }
            }
        }
    }

    return user;
};

/**
 * Updates an employee using a strict Whitelist approach to prevent privilege escalation.
 */
exports.updateEmployee = async (targetId, payload, requestingUser) => {
    const userRole = requestingUser.role?.toLowerCase();
    if (userRole === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('You can only update your own profile', 403);
    }

    let user = await User.findById(targetId);
    if (!user) throw new AppError('Employee not found', 404);

    if (requestingUser.organizationId && (!user.organizationId || user.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to update this employee profile', 403);
    }

    // Prevent modifying employeeId/identity paths
    if (payload.employeeId) delete payload.employeeId;
    if (payload.id) delete payload.id;
    if (payload._id) delete payload._id;

    if (userRole === 'employee') {
        const allowedTopKeys = ['profile', 'settings'];
        const keys = Object.keys(payload);
        let hasRestrictedKeys = keys.some(key => !allowedTopKeys.includes(key));

        if (!hasRestrictedKeys && payload.profile) {
            const profileKeys = Object.keys(payload.profile || {});
            const allowedProfileKeys = ['settings', 'employment'];
            hasRestrictedKeys = profileKeys.some(pk => !allowedProfileKeys.includes(pk));

            if (!hasRestrictedKeys && payload.profile.employment) {
                const employmentKeys = Object.keys(payload.profile.employment || {});
                hasRestrictedKeys = employmentKeys.some(ek => ek !== 'skills');
            }
        }

        if (hasRestrictedKeys) {
            throw new AppError('Employees cannot directly modify restricted profile data. Please submit a change request.', 403);
        }

        // Apply allowed employee updates: settings & skills
        if (!user.profile) user.profile = {};
        if (payload.profile && payload.profile.settings) {
            user.profile.settings = {
                ...user.profile.settings,
                ...payload.profile.settings
            };
        }
        if (payload.profile && payload.profile.employment && Array.isArray(payload.profile.employment.skills)) {
            if (!user.profile.employment) user.profile.employment = {};
            user.profile.employment.skills = payload.profile.employment.skills;
        }

        await user.save();
        user = await User.findById(user._id).select('-password').populate('profile.employment.reportingManager', 'name email employeeId role');
    } else {
        // Admin or HR: can update *any* details except the ID.
        delete payload.password;
        
        // Convert nested or dot-notation payloads to Mongoose-friendly dot-notation $set object
        const updateObj = {};
        const flatten = (obj, prefix = '') => {
            if (!obj) return;
            Object.keys(obj).forEach(key => {
                const val = obj[key];
                const newKey = prefix ? `${prefix}.${key}` : key;
                if (val && typeof val === 'object' && !Array.isArray(val) && !(val instanceof Date)) {
                    flatten(val, newKey);
                } else {
                    updateObj[newKey] = val;
                }
            });
        };
        flatten(payload);

        // Standardize empty or invalid reportingManager values to null to clear references properly
        if ('profile.employment.reportingManager' in updateObj) {
            const mgrVal = updateObj['profile.employment.reportingManager'];
            if (mgrVal === '' || mgrVal === 'null' || mgrVal === 'undefined') {
                updateObj['profile.employment.reportingManager'] = null;
            }
        }

        // Defensive Validation Shield: activeAllowances
        if ('profile.financial.activeAllowances' in updateObj) {
            const allowances = updateObj['profile.financial.activeAllowances'];
            if (Array.isArray(allowances)) {
                const filtered = allowances.filter(a => {
                    const hasName = a && typeof a.name === 'string' && a.name.trim() !== '';
                    const hasAmount = a && a.amount !== undefined && Number(a.amount) !== 0;
                    return hasName || hasAmount;
                });
                const invalid = filtered.find(a => {
                    const hasName = a && typeof a.name === 'string' && a.name.trim() !== '';
                    const amount = a && a.amount !== undefined ? Number(a.amount) : 0;
                    return !hasName || amount <= 0;
                });
                if (invalid) {
                    throw new AppError('Please specify a valid name and positive amount for all active allowances.', 400);
                }
                updateObj['profile.financial.activeAllowances'] = filtered.map(a => ({
                    name: a.name.trim(),
                    amount: Number(a.amount)
                }));
            }
        }

        // Defensive Validation Shield: activeDeductions
        if ('profile.financial.activeDeductions' in updateObj) {
            const deductions = updateObj['profile.financial.activeDeductions'];
            if (Array.isArray(deductions)) {
                const filtered = deductions.filter(d => {
                    const hasName = d && typeof d.name === 'string' && d.name.trim() !== '';
                    const hasAmount = d && d.amount !== undefined && Number(d.amount) !== 0;
                    return hasName || hasAmount;
                });
                const invalid = filtered.find(d => {
                    const hasName = d && typeof d.name === 'string' && d.name.trim() !== '';
                    const amount = d && d.amount !== undefined ? Number(d.amount) : 0;
                    return !hasName || amount <= 0;
                });
                if (invalid) {
                    throw new AppError('Please specify a valid name and positive amount for all active deductions.', 400);
                }
                updateObj['profile.financial.activeDeductions'] = filtered.map(d => ({
                    name: d.name.trim(),
                    amount: Number(d.amount)
                }));
            }
        }

        // Security locks: Prevent modifications of IDs
        delete updateObj['employeeId'];
        delete updateObj['_id'];
        delete updateObj['id'];

        user = await User.findByIdAndUpdate(
            targetId,
            { $set: updateObj },
            { returnDocument: 'after', runValidators: true }
        ).select('-password').populate('profile.employment.reportingManager', 'name email employeeId role');
    }

    return user;
};

/**
 * Appends a document securely.
 */
exports.uploadDocument = async (targetId, file, requestingUser) => {
    if (requestingUser.role === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: Cannot upload to another profile', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    if (!file) throw new AppError('No file was uploaded', 400);

    let docType = 'Other';
    const mime = file.mimetype;
    if (mime === 'application/pdf') docType = 'PDF';
    else if (mime === 'image/jpeg') docType = 'JPG';
    else if (mime === 'image/png') docType = 'PNG';
    else if (mime.includes('word') || mime.includes('document')) docType = 'DOCX';

    const newDocument = {
        name: file.originalname,
        type: docType,
        sizeInBytes: file.size,
        fileUrl: `/uploads/${file.filename}` 
    };

    const user = await User.findByIdAndUpdate(
        targetId,
        { $push: { 'profile.records.documents': newDocument } },
        { returnDocument: 'after' }
    ).select('-password');

    return user;
};

/**
 * Appends a certificate securely.
 */
exports.uploadCertificate = async (targetId, file, requestingUser) => {
    if (requestingUser.role === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: Cannot upload to another profile', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    if (!file) throw new AppError('No file was uploaded', 400);

    let docType = 'Other';
    const mime = file.mimetype;
    if (mime === 'application/pdf') docType = 'PDF';
    else if (mime === 'image/jpeg') docType = 'JPG';
    else if (mime === 'image/png') docType = 'PNG';
    else if (mime.includes('word') || mime.includes('document')) docType = 'DOCX';

    const newCertificate = {
        name: file.originalname,
        type: docType,
        sizeInBytes: file.size,
        fileUrl: `/uploads/${file.filename}` 
    };

    const user = await User.findByIdAndUpdate(
        targetId,
        { $push: { 'profile.records.certificates': newCertificate } },
        { returnDocument: 'after' }
    ).select('-password');

    return user;
};

/**
 * Uploads an employee profile photo securely.
 * Only the user themselves can upload/change their own profile photo.
 */
exports.uploadPhoto = async (targetId, file, requestingUser) => {
    // Only the employee themselves, or HR/Admin/SuperAdmin can change profile photo
    const isPrivileged = ['admin', 'hr', 'superadmin'].includes(requestingUser.role?.toLowerCase());
    if (!isPrivileged && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: You can only upload your own profile photo', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    if (!file) throw new AppError('No photo file was uploaded', 400);

    // Clean up old avatar file from disk
    const currentUser = await User.findById(targetId).select('profile.avatar');
    if (currentUser?.profile?.avatar) {
        const fs = require('fs');
        const path = require('path');
        const oldPath = path.join(__dirname, '..', currentUser.profile.avatar);
        if (fs.existsSync(oldPath)) {
            try { fs.unlinkSync(oldPath); } catch (e) { /* ignore cleanup errors */ }
        }
    }

    const avatarUrl = `/uploads/avatars/${file.filename}`;

    const user = await User.findByIdAndUpdate(
        targetId,
        { $set: { 'profile.avatar': avatarUrl } },
        { returnDocument: 'after' }
    ).select('-password');

    if (!user) throw new AppError('Employee not found', 404);

    return user;
};

/**
 * Deletes an employee's profile photo.
 * Only the user themselves can remove their own profile photo.
 */
exports.deletePhoto = async (targetId, requestingUser) => {
    const isPrivileged = ['admin', 'hr', 'superadmin'].includes(requestingUser.role?.toLowerCase());
    if (!isPrivileged && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: You can only remove your own profile photo', 403);
    }

    const currentUser = await User.findById(targetId).select('profile.avatar');
    if (!currentUser) throw new AppError('Employee not found', 404);

    // Delete file from disk
    if (currentUser.profile?.avatar) {
        const fs = require('fs');
        const path = require('path');
        const filePath = path.join(__dirname, '..', currentUser.profile.avatar);
        if (fs.existsSync(filePath)) {
            try { fs.unlinkSync(filePath); } catch (e) { /* ignore cleanup errors */ }
        }
    }

    const user = await User.findByIdAndUpdate(
        targetId,
        { $set: { 'profile.avatar': null } },
        { returnDocument: 'after' }
    ).select('-password');

    return user;
};

/**
 * Appends an HR Note securely to the top of the array.
 */
exports.addNote = async (targetId, text, requestingUser) => {
    if (requestingUser.role === 'employee') {
        throw new AppError('Access Denied: Employees cannot add HR notes', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    if (!text) throw new AppError('Note text is required', 400);

    const newNote = {
        text,
        authorName: requestingUser.name || 'Admin/HR User', 
        authorRole: requestingUser.role
    };

    const user = await User.findByIdAndUpdate(
        targetId,
        { $push: { 'profile.records.notes': { $each: [newNote], $position: 0 } } },
        { returnDocument: 'after' }
    ).select('-password');

    if (!user) throw new AppError('Employee not found', 404);

    return user;
};

exports.deleteEmployee = async (targetId, requestingUser) => {
    // 1. Strict Authorization Gate (Admin/HR/Super Admin only)
    if (!['admin', 'hr', 'superadmin'].includes(requestingUser.role.toLowerCase())) {
        throw new AppError('Access Denied: Only Admin, HR, or Super Admin can delete employees', 403);
    }

    // 2. Prevent self-deletion
    if (requestingUser.id === targetId || requestingUser._id?.toString() === targetId) {
        throw new AppError('Access Denied: You cannot delete your own profile', 400);
    }

    // 3. Retrieve user document
    const user = await User.findById(targetId);
    if (!user) {
        throw new AppError('Employee not found', 404);
    }

    if (requestingUser.organizationId && (!user.organizationId || user.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to delete this employee', 403);
    }

    // 4. Archive inside PastEmployee collection
    await PastEmployee.create({
        originalId: user._id,
        name: user.name,
        gender: user.gender,
        email: user.email,
        employeeId: user.employeeId,
        role: user.role,
        isActive: false, // Inactive as a past employee
        profile: user.profile,
        deletedAt: new Date()
    });

    // 5. Delete from standard active users collection
    await User.findByIdAndDelete(targetId);
};

/**
 * Deletes a document securely.
 */
exports.deleteDocument = async (targetId, documentId, requestingUser) => {
    const userRole = requestingUser.role?.toLowerCase();
    if (userRole === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: Cannot delete document from another profile', 403);
    }
    if (!['admin', 'hr', 'superadmin'].includes(userRole)) {
        throw new AppError('Access Denied: Only Admin, HR, or Super Admin can delete documents', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    const user = await User.findByIdAndUpdate(
        targetId,
        { $pull: { 'profile.records.documents': { _id: documentId } } },
        { returnDocument: 'after' }
    ).select('-password');

    if (!user) throw new AppError('Employee not found', 404);

    return user;
};

/**
 * Deletes a certificate securely.
 */
exports.deleteCertificate = async (targetId, certificateId, requestingUser) => {
    const userRole = requestingUser.role?.toLowerCase();
    if (userRole === 'employee' && requestingUser.id !== targetId) {
        throw new AppError('Access Denied: Cannot delete certificate from another profile', 403);
    }
    if (!['admin', 'hr', 'superadmin'].includes(userRole)) {
        throw new AppError('Access Denied: Only Admin, HR, or Super Admin can delete certificates', 403);
    }

    const targetUser = await User.findById(targetId);
    if (!targetUser) throw new AppError('Employee not found', 404);
    if (requestingUser.organizationId && (!targetUser.organizationId || targetUser.organizationId.toString() !== requestingUser.organizationId.toString())) {
        throw new AppError('Access Denied: You do not have permission to access this employee profile', 403);
    }

    const user = await User.findByIdAndUpdate(
        targetId,
        { $pull: { 'profile.records.certificates': { _id: certificateId } } },
        { returnDocument: 'after' }
    ).select('-password');

    if (!user) throw new AppError('Employee not found', 404);

    return user;
};