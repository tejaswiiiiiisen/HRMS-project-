const express = require('express');
const router = express.Router();
const customerAuthController = require('../controllers/customerAuth');
const { protectCustomer } = require('../middlewares/auth');

router.post('/register', customerAuthController.register);
router.post('/login', customerAuthController.login);
router.post('/logout', customerAuthController.logout);

// Isolated customer session hydration route
router.get('/me', protectCustomer, customerAuthController.getProfile);
router.get('/profile', protectCustomer, customerAuthController.getProfile); // supporting both formats
router.post('/buy-addon', protectCustomer, customerAuthController.buyAddon);
router.post('/change-plan', protectCustomer, customerAuthController.changePlan);

module.exports = router;
