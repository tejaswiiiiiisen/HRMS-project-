const express = require('express');
const router = express.Router();
const customerAuthController = require('../controllers/customerAuth');

router.post('/register', customerAuthController.register);
router.post('/login', customerAuthController.login);
router.post('/logout', customerAuthController.logout);

module.exports = router;
