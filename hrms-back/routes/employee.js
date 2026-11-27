// hrms-back/routes/employee.js
const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const employeeController = require('../controllers/employee');
const { authenticate, authorize } = require('../middlewares/auth');
const upload = require('../middlewares/upload');
const avatarUpload = require('../middlewares/avatarUpload');
const { validatePhoneNumber, validatePostalCode } = require('../utils/addressPhoneValidator');

router.use(authenticate); // Everyone must be logged in

// Validation Formatter Middleware
const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array()[0].msg, // Send the first error message back for sonner toasts
            errors: errors.array()
        });
    }
    next();
};

const createEmployeeValidation = [
    body('name')
        .trim()
        .notEmpty().withMessage('Full name is required')
        .isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
    body('email')
        .trim()
        .isEmail().withMessage('Please provide a valid email address'),
    body('gender')
        .isIn(['Male', 'Female', 'Other']).withMessage('Gender must be Male, Female, or Other'),
    body('role')
        .trim()
        .notEmpty().withMessage('System role is required'),
    // --- Phone Validation (E.164 via libphonenumber-js) ---
    body('profile.personal.phone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('profile.personal.alternatePhone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('profile.personal.phoneCountryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    // --- Address Validation ---
    body('profile.personal.address.addressLine1')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 1 is too long'),
    body('profile.personal.address.addressLine2')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 2 is too long'),
    body('profile.personal.address.country')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.countryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    body('profile.personal.address.state')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.stateCode')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.city')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.postalCode')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value, { req }) => {
            const countryCode = req.body?.profile?.personal?.address?.countryCode;
            if (value && countryCode) {
                const result = validatePostalCode(value, countryCode);
                if (!result.valid) throw new Error(result.error);
            }
            return true;
        }),
    body('profile.personal.address.landmark')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 255 }).withMessage('Landmark is too long'),
    body('profile.personal.address.district')
        .optional({ checkFalsy: true })
        .trim(),
    // --- Employment fields ---
    body('profile.employment.department')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.employmentType')
        .optional({ checkFalsy: true })
        .isIn(['Full-Time', 'Part-Time', 'Contract', 'Internship']).withMessage('Employment type must be Full-Time, Part-Time, Contract, or Internship'),
    body('profile.employment.joiningDate')
        .optional({ checkFalsy: true })
        .isISO8601().withMessage('Please enter a valid joining date'),
    body('profile.employment.workLocation')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.reportingManager')
        .optional({ checkFalsy: true })
        .trim()
        .isMongoId().withMessage('Invalid reporting manager ID'),
    body('profile.employment.shiftId')
        .optional({ checkFalsy: true })
        .isMongoId().withMessage('Invalid shift ID'),
    body('profile.employment.shiftName')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.shiftTiming')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.batchNo')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.financial.pfNumber')
        .optional({ checkFalsy: true })
        .trim(),
    validate
];

const updateEmployeeValidation = [
    body('name')
        .optional()
        .trim()
        .notEmpty().withMessage('Name cannot be empty')
        .isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
    body('email')
        .optional()
        .trim()
        .isEmail().withMessage('Please provide a valid email address'),
    body('role')
        .optional()
        .trim()
        .notEmpty().withMessage('Role cannot be empty'),
    // --- Phone Validation (E.164 via libphonenumber-js) ---
    body('profile.personal.phone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('profile.personal.alternatePhone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('profile.personal.phoneCountryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    body('profile.personal.fathersName')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.dob')
        .optional({ checkFalsy: true })
        .isISO8601().withMessage('Please enter a valid date of birth'),
    // --- Address Validation ---
    body('profile.personal.address.addressLine1')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 1 is too long'),
    body('profile.personal.address.addressLine2')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 2 is too long'),
    body('profile.personal.address.country')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.countryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    body('profile.personal.address.state')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.stateCode')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.city')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.personal.address.postalCode')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value, { req }) => {
            const countryCode = req.body?.profile?.personal?.address?.countryCode;
            if (value && countryCode) {
                const result = validatePostalCode(value, countryCode);
                if (!result.valid) throw new Error(result.error);
            }
            return true;
        }),
    body('profile.personal.address.landmark')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 255 }).withMessage('Landmark is too long'),
    body('profile.personal.address.district')
        .optional({ checkFalsy: true })
        .trim(),
    // --- Employment fields ---
    body('profile.employment.department')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.designation')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.employmentType')
        .optional({ checkFalsy: true })
        .isIn(['Full-Time', 'Part-Time', 'Contract', 'Internship']).withMessage('Employment type must be Full-Time, Part-Time, Contract, or Internship'),
    body('profile.employment.joiningDate')
        .optional({ checkFalsy: true })
        .isISO8601().withMessage('Please enter a valid joining date'),
    body('profile.employment.workLocation')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.reportingManager')
         .optional({ checkFalsy: true })
         .trim()
         .isMongoId().withMessage('Invalid reporting manager ID'),
    body('profile.employment.shiftId')
        .optional({ checkFalsy: true })
        .isMongoId().withMessage('Invalid shift ID'),
    body('profile.employment.shiftName')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.shiftTiming')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.employment.batchNo')
        .optional({ checkFalsy: true })
        .trim(),
    body('profile.financial.pfNumber')
        .optional({ checkFalsy: true })
        .trim(),
    validate
];

// Read Operations (Service layer handles the visibility scoping)
router.get('/', employeeController.getEmployees);
router.get('/check-existing', authorize('admin', 'hr'), employeeController.checkExistingEmployees);
router.get('/import-template', authorize('admin', 'hr'), employeeController.downloadImportTemplate);
router.get('/:id', employeeController.getEmployeeById);

// Write Operations
// STRICT GATE: Only Admin/HR can create employees directly via this route
router.post('/', authorize('admin', 'hr'), createEmployeeValidation, employeeController.createEmployee);
router.post('/bulk-import', authorize('admin', 'hr'), upload.single('file'), employeeController.bulkImport);

// Employees can update their own profile (Service layer whitelists the fields)
router.put('/:id', updateEmployeeValidation, employeeController.updateEmployee);
router.post('/:id/documents', upload.single('document'), employeeController.uploadDocument);
router.post('/:id/certificates', upload.single('certificate'), employeeController.uploadCertificate);
router.post('/:id/photo', avatarUpload.single('photo'), employeeController.uploadPhoto);
router.post('/:id/cheque', upload.single('cheque'), employeeController.uploadCheque);
router.delete('/:id/photo', employeeController.deletePhoto);

// STRICT GATE: Employees cannot add official HR notes
router.post('/:id/notes', authorize('admin', 'hr', 'manager'), employeeController.addNote);

// STRICT GATE: Only Admin/HR can delete/archive employees
router.delete('/:id', authorize('admin', 'hr'), employeeController.deleteEmployee);
router.delete('/:id/documents/:documentId', authorize('admin', 'hr'), employeeController.deleteDocument);
router.delete('/:id/certificates/:certificateId', authorize('admin', 'hr'), employeeController.deleteCertificate);

// STRICT GATE: Only Admin/HR can send employee account credentials
router.post('/send-credentials', authorize('admin', 'hr'), employeeController.sendCredentials);

module.exports = router;