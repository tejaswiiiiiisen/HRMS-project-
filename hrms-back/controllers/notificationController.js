const Notification = require('../models/Notification');

exports.getNotifications = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 20;
        const skip = (page - 1) * limit;

        let query = {};
        if (req.user) {
            query.userId = req.user.id;
        } else if (req.customer) {
            query.customerId = req.customer.id;
        } else {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        // Apply filters
        if (req.query.status === 'unread') {
            query.isRead = false;
        } else if (req.query.status === 'read') {
            query.isRead = true;
        }

        if (req.query.timeframe === 'today') {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            query.createdAt = { $gte: today };
        } else if (req.query.timeframe === 'past') {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            query.createdAt = { $lt: today };
        }

        const notifications = await Notification.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Notification.countDocuments(query);

        res.status(200).json({
            success: true,
            count: notifications.length,
            total,
            totalPages: Math.ceil(total / limit),
            currentPage: page,
            data: notifications
        });
    } catch (error) {
        console.error('Error fetching notifications:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.getUnreadCount = async (req, res) => {
    try {
        let query = { isRead: false };
        if (req.user) {
            query.userId = req.user.id;
        } else if (req.customer) {
            query.customerId = req.customer.id;
        } else {
            return res.status(401).json({ message: 'Unauthorized' });
        }

        const count = await Notification.countDocuments(query);
        res.status(200).json({ success: true, count });
    } catch (error) {
        console.error('Error fetching unread count:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.markAsRead = async (req, res) => {
    try {
        let query = { _id: req.params.id };
        if (req.user) query.userId = req.user.id;
        if (req.customer) query.customerId = req.customer.id;

        const notification = await Notification.findOneAndUpdate(
            query,
            { isRead: true },
            { returnDocument: 'after' }
        );

        if (!notification) {
            return res.status(404).json({ success: false, message: 'Notification not found' });
        }

        res.status(200).json({ success: true, data: notification });
    } catch (error) {
        console.error('Error marking notification as read:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};

exports.markAllAsRead = async (req, res) => {
    try {
        let query = { isRead: false };
        if (req.user) query.userId = req.user.id;
        if (req.customer) query.customerId = req.customer.id;

        await Notification.updateMany(query, { isRead: true });

        res.status(200).json({ success: true, message: 'All notifications marked as read' });
    } catch (error) {
        console.error('Error marking all as read:', error);
        res.status(500).json({ success: false, message: 'Server error' });
    }
};
