const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const controller = require('../controllers/profileUpdateRequest');
const { authenticate, authorize } = require('../middlewares/auth');
const { validatePhoneNumber, validatePostalCode } = require('../utils/addressPhoneValidator');

router.use(authenticate);

const validate = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: errors.array()[0].msg,
            errors: errors.array()
        });
    }
    next();
};

const submitValidation = [
    body('requestedChanges.name')
        .optional()
        .trim()
        .notEmpty().withMessage('Name cannot be empty')
        .isLength({ min: 2 }).withMessage('Name must be at least 2 characters'),
    body('requestedChanges.profile.personal.phone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('requestedChanges.profile.personal.alternatePhone')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value) => {
            const result = validatePhoneNumber(value);
            if (!result.valid) throw new Error(result.error);
            return true;
        }),
    body('requestedChanges.profile.personal.phoneCountryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    body('requestedChanges.profile.personal.fathersName')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.personal.dob')
        .optional({ checkFalsy: true })
        .isISO8601().withMessage('Please enter a valid date of birth'),
    body('requestedChanges.profile.personal.address.addressLine1')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 1 is too long'),
    body('requestedChanges.profile.personal.address.addressLine2')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 500 }).withMessage('Address line 2 is too long'),
    body('requestedChanges.profile.personal.address.country')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.personal.address.countryCode')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ min: 2, max: 3 }).withMessage('Invalid country code'),
    body('requestedChanges.profile.personal.address.state')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.personal.address.stateCode')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.personal.address.city')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.personal.address.postalCode')
        .optional({ checkFalsy: true })
        .trim()
        .custom((value, { req }) => {
            const countryCode = req.body?.requestedChanges?.profile?.personal?.address?.countryCode;
            if (value && countryCode) {
                const result = validatePostalCode(value, countryCode);
                if (!result.valid) throw new Error(result.error);
            }
            return true;
        }),
    body('requestedChanges.profile.personal.address.landmark')
        .optional({ checkFalsy: true })
        .trim()
        .isLength({ max: 255 }).withMessage('Landmark is too long'),
    body('requestedChanges.profile.personal.address.district')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.bankName')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.accountName')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.accountNumber')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.ifscCode')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.branch')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.accountType')
        .optional({ checkFalsy: true })
        .trim(),
    body('requestedChanges.profile.financial.bankDetails.cancelledCheque')
        .optional({ checkFalsy: true })
        .trim(),
    validate
];

// Employee submits their change request
router.post('/', submitValidation, controller.submitRequest);

// Employee fetches their latest request
router.get('/me', controller.getMyRequests);

// HR/Admin fetches all requests
router.get('/', authorize('admin', 'hr', 'superadmin'), controller.getAllRequests);

// HR/Admin reviews a request
router.patch('/:id/review', authorize('admin', 'hr', 'superadmin'), controller.reviewRequest);

module.exports = router;
