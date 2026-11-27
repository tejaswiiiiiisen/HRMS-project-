const { body, param, validationResult } = require('express-validator');

// Validation Formatter Middleware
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

const interviewStatusEnum = ['Scheduled', 'In-Progress', 'Completed', 'Cancelled', 'Evaluation-Pending'];
const recommendationEnum = ['Select', 'Reject', 'Hold', 'None'];

exports.createInterviewValidation = [
    body('jobId')
        .trim()
        .notEmpty().withMessage('Job Opening ID is required')
        .isMongoId().withMessage('Invalid Job Opening ID'),
    body('applicantId')
        .trim()
        .notEmpty().withMessage('Applicant ID is required')
        .isMongoId().withMessage('Invalid Applicant ID'),
    body('status')
        .optional()
        .trim()
        .isIn(interviewStatusEnum).withMessage(`Status must be one of: ${interviewStatusEnum.join(', ')}`),
    body('overallScore')
        .optional()
        .isFloat({ min: 0, max: 100 }).withMessage('Overall score must be a number between 0 and 100'),
    body('recommendation')
        .optional()
        .trim()
        .isIn(recommendationEnum).withMessage(`Recommendation must be one of: ${recommendationEnum.join(', ')}`),
    body('notes')
        .optional()
        .trim(),
    validate
];

exports.updateInterviewValidation = [
    param('id')
        .isMongoId().withMessage('Invalid Interview ID'),
    body('status')
        .optional()
        .trim()
        .isIn(interviewStatusEnum).withMessage(`Status must be one of: ${interviewStatusEnum.join(', ')}`),
    body('overallScore')
        .optional()
        .isFloat({ min: 0, max: 100 }).withMessage('Overall score must be a number between 0 and 100'),
    body('recommendation')
        .optional()
        .trim()
        .isIn(recommendationEnum).withMessage(`Recommendation must be one of: ${recommendationEnum.join(', ')}`),
    body('notes')
        .optional()
        .trim(),
    validate
];

exports.interviewIdValidation = [
    param('id')
        .isMongoId().withMessage('Invalid Interview ID'),
    validate
];

const roundTypeEnum = ['Technical', 'HR', 'System-Coding', 'System-MCQ', 'AI-Video-Screening', 'Behavioral'];

exports.createRoundValidation = [
    param('id')
        .isMongoId().withMessage('Invalid Interview ID'),
    body('roundType')
        .trim()
        .notEmpty().withMessage('Round type is required'),
    body('scheduledTime')
        .notEmpty().withMessage('Scheduled date and time is required')
        .isISO8601().withMessage('Please enter a valid scheduled date and time')
        .custom((value) => {
            if (new Date(value) <= new Date()) {
                throw new Error('Scheduled date and time must be in the future');
            }
            return true;
        }),
    body('durationMinutes')
        .notEmpty().withMessage('Duration is required')
        .isInt({ min: 1 }).withMessage('Duration must be at least 1 minute'),
    body('interviewerName')
        .trim()
        .notEmpty().withMessage('Interviewer is required'),
    body('notes')
        .optional()
        .trim(),
    validate
];

exports.updateRoundValidation = [
    param('id')
        .isMongoId().withMessage('Invalid Interview ID'),
    param('roundId')
        .isMongoId().withMessage('Invalid Round ID'),
    body('roundType')
        .optional()
        .trim(),
    body('scheduledTime')
        .optional()
        .isISO8601().withMessage('Please enter a valid scheduled date and time')
        .custom((value) => {
            if (new Date(value) <= new Date()) {
                throw new Error('Scheduled date and time must be in the future');
            }
            return true;
        }),
    body('durationMinutes')
        .optional()
        .isInt({ min: 1 }).withMessage('Duration must be at least 1 minute'),
    body('interviewerName')
        .optional()
        .trim(),
    body('notes')
        .optional()
        .trim(),
    validate
];

exports.publicTokenParamValidation = [
    param('token')
        .trim()
        .notEmpty().withMessage('Candidate token is required')
        .isLength({ min: 64, max: 64 }).withMessage('Invalid token format'),
    validate
];

exports.submitSystemCheckValidation = [
    param('token')
        .trim()
        .notEmpty().withMessage('Candidate token is required')
        .isLength({ min: 64, max: 64 }).withMessage('Invalid token format'),
    body('cameraPassed')
        .isBoolean().withMessage('Camera verification status must be a boolean')
        .custom(val => val === true).withMessage('Camera diagnostics must pass'),
    body('microphonePassed')
        .isBoolean().withMessage('Microphone verification status must be a boolean')
        .custom(val => val === true).withMessage('Microphone diagnostics must pass'),
    body('browserCompatible')
        .isBoolean().withMessage('Browser compatibility status must be a boolean')
        .custom(val => val === true).withMessage('Browser compatibility diagnostics must pass'),
    body('internetConnected')
        .isBoolean().withMessage('Internet connectivity status must be a boolean')
        .custom(val => val === true).withMessage('Internet connectivity check must pass'),
    validate
];
