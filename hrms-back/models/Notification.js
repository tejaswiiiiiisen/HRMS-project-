const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' }, // For B2B Admin notifications
    title: { type: String, required: true },
    message: { type: String, required: true },
    type: { type: String, required: true }, // e.g., 'LEAVE_APPROVED', 'SYSTEM_ALERT', 'PAYMENT_SUCCESS'
    isRead: { type: Boolean, default: false },
    link: { type: String }, // Optional frontend route to navigate on click
    createdAt: { type: Date, default: Date.now }
});

// Optimized for fetching user's unread notifications quickly
notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ customerId: 1, isRead: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
