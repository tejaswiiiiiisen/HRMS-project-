// hrms-back/routes/task.js
const express = require('express');
const router = express.Router();
const taskController = require('../controllers/task');
const { authenticate } = require('../middlewares/auth');

router.use(authenticate);

// Notice how we scope creations to a specific project via the URL params
router.get('/project/:projectId', taskController.getTasksByProject);
router.post('/project/:projectId', taskController.createTask);

// Update route handles the drag-and-drop
router.put('/:taskId/move', taskController.moveTask);
router.put('/:taskId', taskController.updateTask);
router.delete('/:taskId', taskController.deleteTask);

module.exports = router;