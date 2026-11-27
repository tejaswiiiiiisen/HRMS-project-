const express = require('express');
const router = express.Router();
const noteController = require('../controllers/noteController');
const { authenticate } = require('../middlewares/auth');

// All note routes require authentication
router.use(authenticate);

router.route('/')
    .get(noteController.getNotes)
    .post(noteController.createNote);

router.post('/arrange', noteController.autoArrange);

router.route('/:id')
    .put(noteController.updateNote)
    .delete(noteController.deleteNote);

router.patch('/:id/position', noteController.updatePosition);

module.exports = router;
