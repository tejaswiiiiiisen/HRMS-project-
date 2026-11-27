const express = require('express');
const router = express.Router();
const { body, validationResult } = require('express-validator');
const inquiryController = require('../controllers/inquiry');

// Validation Formatter Middleware for Inquiry API
const validateInquiry = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            success: false,
            message: "Failed to submit inquiry"
        });
    }
    next();
};

// Validations according to specifications
const inquiryValidationRules = [
    body('name')
        .trim()
        .notEmpty().withMessage('Name is required.'),
    body('email')
        .trim()
        .notEmpty().withMessage('Email is required.')
        .isEmail().withMessage('Please enter a valid email address.'),
    body('message')
        .trim()
        .notEmpty().withMessage('Message is required.'),
    body('phone')
        .optional({ checkFalsy: true })
        .trim(),
    body('subject')
        .optional({ checkFalsy: true })
        .trim(),
    validateInquiry
];

// Mount POST route
router.post('/', inquiryValidationRules, inquiryController.submitInquiry);

module.exports = router;
