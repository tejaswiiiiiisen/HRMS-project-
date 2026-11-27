const express = require('express');
const { getPolicies, uploadPolicy } = require('../controllers/policy');
const { authenticate } = require('../middlewares/auth');
const upload = require('../middlewares/upload');

const router = express.Router();

// All policy actions require authenticated users
router.use(authenticate);

router
    .route('/')
    .get(getPolicies) // All roles (Admin, HR, Employee) can fetch the active policies
    .post(upload.single('file'), uploadPolicy); // Role checks are safely validated inside controller

module.exports = router;
