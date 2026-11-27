const express = require('express');
const router = express.Router();
const devAttendanceController = require('../controllers/devAttendance');

router.post('/kiosk-attendance', devAttendanceController.kioskAttendance);

module.exports = router;
