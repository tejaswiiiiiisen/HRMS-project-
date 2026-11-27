const express = require('express');
const router = express.Router();
const interviewController = require('./interview.controller');
const { authenticate, authorize, checkPlan } = require('../../middlewares/auth');
const { 
    createInterviewValidation, 
    updateInterviewValidation, 
    interviewIdValidation,
    createRoundValidation,
    updateRoundValidation,
    publicTokenParamValidation,
    submitSystemCheckValidation
} = require('./interview.validation');

// Public candidate portal endpoints (No session auth required)
router.route('/public/round/:token')
    .get(publicTokenParamValidation, interviewController.getPublicRoundByToken);

router.route('/public/round/:token/system-check')
    .post(submitSystemCheckValidation, interviewController.submitPublicSystemCheck);

// Enforce authentication and role-based access control (Admin & HR)
router.use(authenticate);
router.use(checkPlan('Professional'));
router.use(authorize('Admin', 'HR'));

// Mount routes
router.route('/')
    .post(createInterviewValidation, interviewController.createInterview)
    .get(interviewController.getInterviews);

router.route('/:id')
    .get(interviewIdValidation, interviewController.getInterviewById)
    .patch(updateInterviewValidation, interviewController.updateInterview)
    .delete(interviewIdValidation, interviewController.deleteInterview);

router.route('/:id/rounds')
    .post(createRoundValidation, interviewController.createRound);

router.route('/:id/rounds/:roundId')
    .patch(updateRoundValidation, interviewController.updateRound);

router.route('/:id/decision')
    .post(interviewController.saveHiringDecision);

module.exports = router;
