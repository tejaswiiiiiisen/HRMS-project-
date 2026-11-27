const Notification = require('../models/Notification');

let ioInstance;

exports.setIo = (io) => {
    ioInstance = io;
};

exports.sendNotification = async ({ userId, customerId, orgId, title, message, type, link }) => {
    try {
        const payload = { title, message, type, link };
        if (userId) payload.userId = userId;
        if (customerId) payload.customerId = customerId;

        if (!userId && orgId) {
            payload.customerId = orgId; // Typically orgId == customerId
        }

        const notification = await Notification.create(payload);

        if (ioInstance) {
            if (userId) {
                ioInstance.to(userId.toString()).emit('new_notification', notification);
            } else if (customerId || orgId) {
                const targetOrg = customerId || orgId;
                ioInstance.to(`org_${targetOrg.toString()}`).emit('new_notification', notification);
            }
        }

        return notification;
    } catch (error) {
        console.error('Error sending notification:', error);
        return null;
    }
};
