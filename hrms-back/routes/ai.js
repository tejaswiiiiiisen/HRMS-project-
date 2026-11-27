const express = require('express');
const router = express.Router();
const aiController = require('../controllers/aiController');
const { protectEmployee } = require('../middlewares/auth');

// All AI assistant routes require employee authentication
router.use(protectEmployee);

// Chat proxy endpoint
router.post('/chat', aiController.chatWithAssistant);

// Dashboard AI Insights
router.get('/insights', aiController.getDashboardInsights);

// AI Greeting
router.get('/greeting', aiController.getAIGreeting);

// Conversation management proxy endpoints
router.post('/conversations', aiController.createConversation);
router.get('/conversations', aiController.listConversations);
router.get('/conversations/:id', aiController.getConversationHistory);
router.delete('/conversations/:id', aiController.deleteConversation);
router.patch('/conversations/:id', aiController.renameConversation);

module.exports = router;
