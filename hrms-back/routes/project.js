// hrms-back/routes/project.js
const express = require('express');
const router = express.Router();
const projectController = require('../controllers/project');
const { authenticate, authorize } = require('../middlewares/auth');

router.use(authenticate);

// Read-only access is filtered internally by the service based on user ID
router.get('/', projectController.getProjects);
router.get('/:id', projectController.getProjectById);

// Write access is strictly protected at the router level
router.post('/', authorize('admin', 'hr', 'manager'), projectController.createProject);
router.put('/:id', authorize('admin', 'hr', 'manager'), projectController.updateProject);
router.delete('/:id', authorize('admin', 'hr', 'manager'), projectController.deleteProject);

module.exports = router;