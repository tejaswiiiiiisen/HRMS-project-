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

exports.startSessionValidation = [
    body('interviewRoundId')
        .trim()
        .notEmpty().withMessage('Interview Round ID is required')
        .isMongoId().withMessage('Invalid Interview Round ID'),
    validate
];

exports.sessionIdValidation = [
    param('id')
        .isMongoId().withMessage('Invalid AI Interview Session ID'),
    validate
];

exports.submitAnswerValidation = [
    param('id')
        .isMongoId().withMessage('Invalid AI Interview Session ID'),
    body('questionId')
        .trim()
        .notEmpty().withMessage('Question ID is required')
        .isMongoId().withMessage('Invalid Question ID'),
    body('answer')
        .trim()
        .notEmpty().withMessage('Candidate answer text is required')
        .isLength({ max: 5000 }).withMessage('Answer text cannot exceed 5000 characters'),
    validate
];
