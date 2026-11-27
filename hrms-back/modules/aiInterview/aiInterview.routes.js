const express = require('express');
const router = express.Router();
const aiInterviewController = require('./aiInterview.controller');
const { 
    startSessionValidation, 
    sessionIdValidation, 
    submitAnswerValidation 
} = require('./aiInterview.validation');

// All AI Interview Session routes are public to support Candidate Portal access.
// Tenant/Organization isolation is verified inside the service layer.
router.route('/session/start')
    .post(startSessionValidation, aiInterviewController.startSession);

router.route('/session/:id')
    .get(sessionIdValidation, aiInterviewController.getSessionById);

router.route('/session/:id/question')
    .post(sessionIdValidation, aiInterviewController.generateNextQuestion);

router.route('/session/:id/generate-question')
    .post(sessionIdValidation, aiInterviewController.generateNextQuestion);

router.route('/session/:id/answer')
    .post(submitAnswerValidation, aiInterviewController.submitAnswer);

router.route('/session/:id/complete')
    .post(sessionIdValidation, aiInterviewController.completeSession);

module.exports = router;
