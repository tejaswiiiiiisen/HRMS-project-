const express = require('express');
const router = express.Router();
const recruitmentController = require('../controllers/recruitment');
const { authenticate, authorize } = require('../middlewares/auth');

// Public career portals
router.get('/public/careers/:organizationSlug/jobs', recruitmentController.getPublicJobs);
router.get('/public/careers/:organizationSlug/jobs/:jobSlug', recruitmentController.getPublicJobBySlug);
router.post('/public/careers/:organizationSlug/jobs/:jobSlug/apply', recruitmentController.submitApplication);

// HR/Admin authenticated routes
router.use(authenticate);
router.use(authorize('HR', 'Admin'));

router.route('/jobs')
    .get(recruitmentController.getJobs)
    .post(recruitmentController.createJob);

router.route('/jobs/:id')
    .put(recruitmentController.updateJob)
    .delete(recruitmentController.deleteJob);

router.route('/applicants')
    .get(recruitmentController.getApplicants);

router.route('/applicants/:id/status')
    .patch(recruitmentController.updateApplicantStatus);

router.route('/applicants/:id')
    .get(recruitmentController.getApplicantById)
    .delete(recruitmentController.deleteApplicant);

router.route('/applicants/:id/rescreen')
    .post(recruitmentController.rescreenApplicant);

module.exports = router;
