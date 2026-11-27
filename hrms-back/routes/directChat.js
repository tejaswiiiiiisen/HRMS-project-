const express = require('express');
const router = express.Router();
const { protectEmployee: protect } = require('../middlewares/auth');
const {
    getConversations,
    getMessages,
    sendMessage,
    markAsRead
} = require('../controllers/directChatController');

router.use(protect);

router.get('/conversations', getConversations);
router.get('/messages/:otherUserId', getMessages);
router.post('/messages', sendMessage);
router.put('/read/:otherUserId', markAsRead);

module.exports = router;
