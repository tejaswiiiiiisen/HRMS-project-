const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notificationController');
const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const Customer = require('../models/Customer');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';

// Custom auth middleware that accepts both employee and customer tokens
const protectAny = async (req, res, next) => {
    try {
        let token = req.cookies?.hrms_token || req.cookies?.token || req.cookies?.customer_token;

        if (!token && req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
            token = req.headers.authorization.split(' ')[1];
        }

        if (!token) {
            return next(new AppError('Not authorized, no token provided', 401));
        }

        const decoded = jwt.verify(token, JWT_SECRET);

        if (decoded.scope === 'customer') {
            const customer = await Customer.findById(decoded.id || decoded.userId).lean();
            if (!customer) return next(new AppError('Customer not found', 401));
            req.customer = { id: customer._id.toString() };
        } else {
            const user = await User.findById(decoded.id || decoded.userId).lean();
            if (!user) return next(new AppError('User not found', 401));
            req.user = { id: user._id.toString() };
        }

        next();
    } catch (error) {
        return next(new AppError('Invalid or expired token', 401));
    }
};

router.use(protectAny);

router.get('/', notificationController.getNotifications);
router.get('/unread-count', notificationController.getUnreadCount);
router.put('/:id/read', notificationController.markAsRead);
router.put('/read-all', notificationController.markAllAsRead);

module.exports = router;
