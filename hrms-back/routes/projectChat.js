const express = require('express');
const router = express.Router();
const { protectEmployee: protect } = require('../middlewares/auth');
const {
    getProjectMessages,
    sendProjectMessage
} = require('../controllers/projectChatController');

router.use(protect);

router.get('/:projectId', getProjectMessages);
router.post('/messages', sendProjectMessage);

module.exports = router;
