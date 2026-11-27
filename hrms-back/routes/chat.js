const express = require('express');
const router = express.Router();
const chatController = require('../controllers/chatController');

// Route for sending a chat message to the RAG-enabled chatbot assistant
router.post('/', chatController.handleChatMessage);

// Route for clearing the active conversation history
router.delete('/clear/:sessionId', chatController.clearChatHistory);
router.get('/clear/:sessionId', chatController.clearChatHistory); // GET support for easy web client actions

module.exports = router;
