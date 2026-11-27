const employeeService = require('../services/employeeService');
const asyncHandler = require('../utils/asyncHandler');
const User = require('../models/User');
const { sendMail } = require('../utils/mail');
const { getCredentialTemplate } = require('../utils/emailTemplate');

/**
 * @swagger
 * /employees:
 *   post:
 *     summary: Create a new employee (HR only)
 *     tags: [Employee]
 *     security:
 *       - bearerAuth: []
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: Employee created successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       403:
 *         description: Access denied
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.createEmployee = asyncHandler(async (req, res, next) => {
    // Prevent privilege escalation: HR cannot create Admins
    const creatorRole = req.user?.role?.toLowerCase();
    
    // Normalize target role to lowercase to match the Mongoose schema's enum
    if (req.body.role) {
        req.body.role = req.body.role.toLowerCase();
    }
    const targetRole = req.body.role;

    if (creatorRole === 'hr' && targetRole === 'admin') {
        return res.status(403).json({
            status: "error",
            message: "Access Denied: HR professionals cannot create System Admins"
        });
    }

    // Assign creator's organizationId
    req.body.organizationId = req.user?.organizationId;

    if (req.user?.organizationId) {
        const Company = require('../models/Company');
        const company = await Company.findById(req.user.organizationId);
        if (company) {
            if (!req.body.profile) req.body.profile = {};
            if (!req.body.profile.personal) req.body.profile.personal = {};
            if (!req.body.profile.employment) req.body.profile.employment = {};
            req.body.profile.employment.companyName = company.companyName;
        }
    }

    // Verify employee limit
    const { checkEmployeeLimit } = require('../utils/orgLimit');
    if (targetRole !== 'admin') {
        await checkEmployeeLimit(req.body.organizationId);
    }

    // Force password change on first login
    req.body.mustChangePassword = true;

    const user = await User.create(req.body);

    // Notify the newly created employee
    const notificationService = require('../services/notificationService');
    await notificationService.sendNotification({
        userId: user._id,
        orgId: req.user?.organizationId,
        title: 'Welcome to HRMS Portal',
        message: 'Your employee account has been created successfully.',
        type: 'ACCOUNT_CREATED',
        link: '/profile'
    });

    // Notify the creator (HR/Admin) that the employee was created successfully
    if (req.user && req.user.id) {
        await notificationService.sendNotification({
            userId: req.user.id,
            orgId: req.user.organizationId,
            title: 'Employee Created',
            message: `The employee account for ${user.name} has been created successfully.`,
            type: 'EMPLOYEE_CREATED',
            link: `/employees/${user._id}`
        });
    }

    res.status(201).json({ success: true, user });
});

/**
 * @swagger
 * /employees:
 *   get:
 *     summary: Get employees list
 *     description: Employee role sees only self, HR/Manager sees all active users
 *     tags: [Employee]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: Employees retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: array
 *               items:
 *                 $ref: '#/components/schemas/User'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getEmployees = asyncHandler(async (req, res, next) => {
    // Pass the requesting user and the query params to the service
    const data = await employeeService.getEmployees(req.user, req.query);
    res.status(200).json({ success: true, ...data });
});

/**
 * @swagger
 * /employees/{id}:
 *   get:
 *     summary: Get employee by ID
 *     description: Employee role can only view own profile
 *     tags: [Employee]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *     responses:
 *       200:
 *         description: Employee retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       403:
 *         description: Access denied
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Employee not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getEmployeeById = asyncHandler(async (req, res, next) => {
    const user = await employeeService.getEmployeeById(req.params.id, req.user);
    res.status(200).json({ success: true, user });
});

/**
 * @swagger
 * /employees/{id}:
 *   put:
 *     summary: Update employee
 *     description: Employee role can only update own profile (cannot change role or isActive)
 *     tags: [Employee]
 *     security:
 *       - bearerAuth: []
 *     parameters:
 *       - in: path
 *         name: id
 *         required: true
 *         schema:
 *           type: string
 *         description: Employee ID
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name:
 *                 type: string
 *               email:
 *                 type: string
 *                 format: email
 *               team:
 *                 type: string
 *               profile:
 *                 type: object
 *                 properties:
 *                   phone:
 *                     type: string
 *                   address:
 *                     type: string
 *     responses:
 *       200:
 *         description: Employee updated successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       403:
 *         description: Access denied
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       404:
 *         description: Employee not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.updateEmployee = asyncHandler(async (req, res, next) => {
    const user = await employeeService.updateEmployee(req.params.id, req.body, req.user);

    // Notify Admins/HR
    if (user.organizationId) {
        const notificationService = require('../services/notificationService');
        await notificationService.sendNotification({
            orgId: user.organizationId,
            title: 'Employee Profile Updated',
            message: `${user.name} has updated their profile.`,
            type: 'EMPLOYEE_UPDATED',
            link: `/employees/${user._id}`
        });
    }

    res.status(200).json({ success: true, message: 'Profile updated successfully', user });
});

exports.uploadDocument = asyncHandler(async (req, res, next) => {
    const user = await employeeService.uploadDocument(req.params.id, req.file, req.user);
    res.status(200).json({ success: true, message: 'Document uploaded successfully', user });
});

exports.uploadCertificate = asyncHandler(async (req, res, next) => {
    const user = await employeeService.uploadCertificate(req.params.id, req.file, req.user);
    res.status(200).json({ success: true, message: 'Certificate uploaded successfully', user });
});

exports.uploadPhoto = asyncHandler(async (req, res, next) => {
    const user = await employeeService.uploadPhoto(req.params.id, req.file, req.user);
    res.status(200).json({ success: true, message: 'Photo uploaded successfully', user });
});

exports.uploadCheque = asyncHandler(async (req, res, next) => {
    const AppError = require('../utils/AppError');
    if (req.user.role === 'employee' && req.user.id !== req.params.id) {
        throw new AppError('Access Denied: Cannot upload to another profile', 403);
    }
    if (!req.file) throw new AppError('No file was uploaded', 400);
    const fileUrl = `/uploads/${req.file.filename}`;
    res.status(200).json({ success: true, fileUrl });
});

exports.deletePhoto = asyncHandler(async (req, res, next) => {
    const user = await employeeService.deletePhoto(req.params.id, req.user);
    res.status(200).json({ success: true, message: 'Photo removed successfully', user });
});

exports.addNote = asyncHandler(async (req, res, next) => {
    const user = await employeeService.addNote(req.params.id, req.body.text, req.user);
    res.status(200).json({ success: true, message: 'Note added successfully', user });
});

exports.deleteEmployee = asyncHandler(async (req, res, next) => {
    await employeeService.deleteEmployee(req.params.id, req.user);
    
    // Notify the Admin/HR who deleted the employee
    if (req.user && req.user.id) {
        const notificationService = require('../services/notificationService');
        await notificationService.sendNotification({
            userId: req.user.id,
            orgId: req.user.organizationId,
            title: 'Employee Deleted',
            message: `The employee has been deleted and archived successfully.`,
            type: 'EMPLOYEE_DELETED',
            link: '/employees'
        });
    }

    res.status(200).json({ success: true, message: 'Employee deleted and archived successfully' });
});

exports.sendCredentials = asyncHandler(async (req, res, next) => {
    const { name, email, password } = req.body;
    
    if (!name || !email || !password) {
        return res.status(400).json({
            success: false,
            message: "Missing required fields: name, email, or password"
        });
    }

    try {
        const htmlContent = getCredentialTemplate(name, email, password);
        await sendMail({
            to: email,
            subject: "Your HRMS Account Credentials",
            html: htmlContent
        });

        res.status(200).json({
            success: true,
            message: "Credentials email sent successfully to " + email
        });
    } catch (err) {
        console.error("Nodemailer error sending credentials:", err);
        res.status(500).json({
            success: false,
            message: "Failed to send email. Please check your SMTP settings in .env."
        });
    }
});

exports.deleteDocument = asyncHandler(async (req, res, next) => {
    const user = await employeeService.deleteDocument(req.params.id, req.params.documentId, req.user);
    res.status(200).json({ success: true, message: 'Document deleted successfully', user });
});

exports.deleteCertificate = asyncHandler(async (req, res, next) => {
    const user = await employeeService.deleteCertificate(req.params.id, req.params.certificateId, req.user);
    res.status(200).json({ success: true, message: 'Certificate deleted successfully', user });
});

exports.checkExistingEmployees = asyncHandler(async (req, res, next) => {
    const organizationId = req.user.organizationId;
    const count = await User.countDocuments({
        organizationId,
        _id: { $ne: req.user.id }
    });
    res.status(200).json({
        success: true,
        exists: count > 0,
        count
    });
});

exports.downloadImportTemplate = asyncHandler(async (req, res, next) => {
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Employee Import Template');

    worksheet.columns = [
        { header: 'Employee', key: 'name', width: 20 },
        { header: 'Department', key: 'department', width: 18 },
        { header: 'Role', key: 'role', width: 12 },
        { header: 'Email', key: 'email', width: 25 },
        { header: 'Phone', key: 'phone', width: 15 },
        { header: 'Joining Date', key: 'joiningDate', width: 15 },
        { header: 'Gender', key: 'gender', width: 12 },
        { header: 'Employee ID', key: 'employeeId', width: 15 },
        { header: 'Employment Type', key: 'employmentType', width: 18 },
        { header: 'Salary', key: 'salary', width: 12 },
        { header: 'Work Location', key: 'workLocation', width: 15 },
        { header: 'Blood Group', key: 'bloodGroup', width: 15 }
    ];

    worksheet.addRow({
        name: 'John Doe',
        department: 'Engineering',
        role: 'Employee',
        email: 'john.doe@example.com',
        phone: '+91 9876543210',
        joiningDate: '2026-06-16',
        gender: 'Male',
        employeeId: 'EMP-1001',
        employmentType: 'Full-Time',
        salary: 75000,
        workLocation: 'Remote',
        bloodGroup: 'O+'
    });

    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', 'attachment; filename=Employee_Import_Template.xlsx');

    await workbook.xlsx.write(res);
    res.end();
});

exports.bulkImport = asyncHandler(async (req, res, next) => {
    if (!req.file) {
        return res.status(400).json({ success: false, message: 'Please upload a file.' });
    }

    const { mode = 'add' } = req.body;
    const organizationId = req.user.organizationId;

    // Check if other employees exist
    const otherEmployeesCount = await User.countDocuments({
        organizationId,
        _id: { $ne: req.user.id }
    });

    // Overwrite mode logic - delete other employees in organization
    if (mode === 'overwrite' && otherEmployeesCount > 0) {
        await User.deleteMany({
            organizationId,
            _id: { $ne: req.user.id }
        });
    }

    // Get company details for fallback
    let companyName = '';
    if (organizationId) {
        const Company = require('../models/Company');
        const company = await Company.findById(organizationId);
        if (company) {
            companyName = company.companyName;
        }
    }

    // Parse the file using XLSX
    const XLSX = require('xlsx');
    let rawRows = [];
    try {
        const workbook = XLSX.readFile(req.file.path);
        const sheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[sheetName];
        rawRows = XLSX.utils.sheet_to_json(worksheet, { defval: '' });
    } catch (parseError) {
        console.error('Failed to parse uploaded file:', parseError);
        return res.status(400).json({ success: false, message: 'Failed to parse file. Please verify format is valid Excel/CSV.' });
    }

    // Validate headers
    if (rawRows.length === 0) {
        return res.status(400).json({ success: false, message: 'The uploaded file is empty.' });
    }

    // Map headers to canonical database fields
    const getCanonicalHeader = (headerStr) => {
        const h = headerStr.trim().toLowerCase().replace(/[\s_-]+/g, '');
        if (h === 'employee' || h === 'name' || h === 'fullname' || h === 'employeename') return 'name';
        if (h === 'department' || h === 'dept') return 'department';
        if (h === 'role') return 'role';
        if (h === 'email' || h === 'emailaddress') return 'email';
        if (h === 'phone' || h === 'telephone' || h === 'mobile' || h === 'phonenumber') return 'phone';
        if (h === 'joiningdate' || h === 'doj' || h === 'dateofjoining') return 'joiningDate';
        
        // Optional core fields
        if (h === 'gender') return 'gender';
        if (h === 'employeeid' || h === 'empid') return 'employeeId';
        if (h === 'employmenttype' || h === 'type') return 'employmentType';
        if (h === 'salary' || h === 'basicpay' || h === 'basicsalary') return 'salary';
        if (h === 'worklocation' || h === 'location') return 'workLocation';
        
        return null;
    };

    const firstRowHeaders = Object.keys(rawRows[0]);
    const canonicalHeadersMap = {};
    const extraHeaders = [];

    firstRowHeaders.forEach(header => {
        const canonical = getCanonicalHeader(header);
        if (canonical) {
            canonicalHeadersMap[header] = canonical;
        } else {
            extraHeaders.push(header);
        }
    });

    const mappedCanonicalFields = Object.values(canonicalHeadersMap);
    const requiredCanonicalFields = ['name', 'department', 'role', 'email', 'phone', 'joiningDate'];
    const missingCanonical = requiredCanonicalFields.filter(field => !mappedCanonicalFields.includes(field));

    if (missingCanonical.length > 0) {
        const displayNames = {
            name: 'Employee',
            department: 'Department',
            role: 'Role',
            email: 'Email',
            phone: 'Phone',
            joiningDate: 'Joining Date'
        };
        const missingDisplay = missingCanonical.map(f => displayNames[f]);
        return res.status(400).json({
            success: false,
            message: `Required columns are missing. Please ensure the file has the following columns: ${missingDisplay.join(', ')}.`
        });
    }

    // Load existing database users for duplicate detection (unless wiped)
    const existingUsers = (mode === 'overwrite') ? [] : await User.find({ organizationId, role: { $ne: 'superadmin' } }).select('email employeeId');
    const existingEmails = new Set(existingUsers.map(u => u.email.toLowerCase()));
    const existingEmpIds = new Set(existingUsers.map(u => u.employeeId ? u.employeeId.toLowerCase() : ''));

    const seenEmails = new Set();
    const seenEmpIds = new Set();

    const { getOrgLimitDetails } = require('../utils/orgLimit');
    const limitDetails = await getOrgLimitDetails(organizationId);
    let remainingSlots = mode === 'overwrite'
        ? (limitDetails.totalCapacity === Infinity ? Infinity : limitDetails.totalCapacity - 1)
        : limitDetails.remainingSlots;

    const summary = {
        totalRows: rawRows.length,
        successCount: 0,
        skippedCount: 0,
        duplicateCount: 0,
        failedCount: 0,
        imported: [], // Successfully created employees { name, email, password }
        failures: []  // { row: index, name: ..., email: ..., reason: ... }
    };

    // Helper to generate employee password
    const generateTempPassword = (name) => {
        const firstName = (name || 'Employee').trim().split(' ')[0];
        const capitalized = firstName.charAt(0).toUpperCase() + firstName.slice(1);
        const randomNum = Math.floor(1000 + Math.random() * 9000);
        return `Hrms${capitalized}@${randomNum}`;
    };

    // Process rows
    for (let i = 0; i < rawRows.length; i++) {
        const row = rawRows[i];
        
        let name = '';
        let email = '';
        let genderRaw = '';
        let roleRaw = '';
        let employeeId = '';
        let department = '';
        let joiningDate = '';
        let employmentType = '';
        let salary = 0;
        let workLocation = '';
        let phone = '';
        const additionalInfo = {};

        // Map row values using canonicalHeadersMap
        for (const [header, val] of Object.entries(row)) {
            const canonical = canonicalHeadersMap[header];
            const cleanVal = String(val !== undefined && val !== null ? val : '').trim();

            if (canonical) {
                switch (canonical) {
                    case 'name':
                        name = cleanVal;
                        break;
                    case 'email':
                        email = cleanVal.toLowerCase();
                        break;
                    case 'gender':
                        genderRaw = cleanVal;
                        break;
                    case 'role':
                        roleRaw = cleanVal.toLowerCase();
                        break;
                    case 'employeeId':
                        employeeId = cleanVal;
                        break;
                    case 'department':
                        department = cleanVal;
                        break;
                    case 'joiningDate':
                        joiningDate = cleanVal;
                        break;
                    case 'employmentType':
                        employmentType = cleanVal;
                        break;
                    case 'salary':
                        salary = Number(cleanVal) || 0;
                        break;
                    case 'workLocation':
                        workLocation = cleanVal;
                        break;
                    case 'phone':
                        phone = cleanVal;
                        break;
                }
            } else {
                if (cleanVal !== '') {
                    additionalInfo[header.trim()] = cleanVal;
                }
            }
        }

        const rowIndex = i + 2; // Rows are 2-indexed in Excel (Row 1 is headers)

        // 1. Basic Required Validation
        if (!name) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, email, reason: 'Name is required' });
            continue;
        }
        if (name.length < 2) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Name must be at least 2 characters' });
            continue;
        }
        if (!email) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, reason: 'Email is required' });
            continue;
        }
        const emailRegex = /^\S+@\S+\.\S+$/;
        if (!emailRegex.test(email)) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Invalid email address format' });
            continue;
        }
        if (!department) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Department is required' });
            continue;
        }
        if (!roleRaw) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Role is required' });
            continue;
        }
        const validRoles = ['employee', 'manager', 'hr', 'admin'];
        if (!validRoles.includes(roleRaw)) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Role must be Employee, Manager, HR, or Admin' });
            continue;
        }
        if (!phone) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Phone is required' });
            continue;
        }
        if (!joiningDate) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Joining Date is required' });
            continue;
        }

        // Validate gender if present, otherwise default to 'Other'
        let gender = 'Other';
        if (genderRaw) {
            const validGenders = ['male', 'female', 'other'];
            if (!validGenders.includes(genderRaw.toLowerCase())) {
                summary.failedCount++;
                summary.failures.push({ row: rowIndex, name, email, reason: 'Gender must be Male, Female, or Other' });
                continue;
            }
            gender = genderRaw.charAt(0).toUpperCase() + genderRaw.slice(1).toLowerCase();
        }

        // 2. Duplicate checks (Email and Employee ID)
        if (existingEmails.has(email) || seenEmails.has(email)) {
            summary.duplicateCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Duplicate email (already exists or repeated in file)' });
            continue;
        }

        if (employeeId) {
            if (existingEmpIds.has(employeeId.toLowerCase()) || seenEmpIds.has(employeeId.toLowerCase())) {
                summary.duplicateCount++;
                summary.failures.push({ row: rowIndex, name, email, reason: `Duplicate Employee ID "${employeeId}"` });
                continue;
            }
        }

        // 3. Organization Limit check
        if (roleRaw !== 'admin' && remainingSlots !== Infinity && remainingSlots <= 0) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Employee limit capacity reached' });
            continue;
        }

        // Generate password and user details
        const tempPassword = generateTempPassword(name);
        const resolvedEmpId = employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`;

        // Parse joining date
        let validJoiningDate = new Date();
        const parsedDoj = new Date(joiningDate);
        if (isNaN(parsedDoj.getTime())) {
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: 'Invalid Joining Date format' });
            continue;
        }
        validJoiningDate = parsedDoj;

        const validEmpType = ['Full-Time', 'Part-Time', 'Contract', 'Internship'].includes(employmentType) ? employmentType : 'Full-Time';

        try {
            await User.create({
                name,
                email,
                password: tempPassword,
                role: roleRaw,
                gender,
                employeeId: resolvedEmpId,
                organizationId,
                mustChangePassword: true,
                profile: {
                    personal: { phone, address: '' },
                    employment: {
                        department,
                        joiningDate: validJoiningDate,
                        employmentType: validEmpType,
                        companyName,
                        workLocation
                    },
                    financial: {
                        basicSalary: salary
                    },
                    additionalInfo
                }
            });

            // Success state
            summary.successCount++;
            if (roleRaw !== 'admin') {
                remainingSlots--;
            }
            seenEmails.add(email);
            if (employeeId) {
                seenEmpIds.add(employeeId.toLowerCase());
            }

            summary.imported.push({
                name,
                email,
                password: tempPassword
            });
        } catch (err) {
            console.error('Error creating user in bulk import:', err);
            summary.failedCount++;
            summary.failures.push({ row: rowIndex, name, email, reason: err.message || 'Database error occurred' });
        }
    }

    // Clean up uploaded file
    try {
        const fs = require('fs');
        if (fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
    } catch (cleanErr) {
        console.error('Failed to delete uploaded bulk import file:', cleanErr);
    }

    res.status(200).json({
        success: true,
        summary
    });
});