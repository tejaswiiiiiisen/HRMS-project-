const express = require("express");
const {
    getCompanySettings,
    updateCompanySettings,
    updateNotificationPrefs,
    getNotificationPrefs,
    getActiveSessions,
    revokeOtherSessions,
    searchEmployees,
    adminPasswordOverride,
    updateCompanyDeactivation
} = require("../controllers/settings");
const { authenticate, authorize } = require("../middlewares/auth");
const upload = require("../middlewares/upload");
const rateLimit = require("express-rate-limit");

const router = express.Router();

// Sensitive operations rate limiter to prevent brute-force attacks
const securityLimiter = rateLimit({
    windowMs: 15 * 60 * 1000, // 15 minutes
    max: 15, // Max 15 requests per IP
    message: { success: false, message: 'Too many security actions triggered. Please try again in 15 minutes.' }
});

// Public routes (anyone can see company branding details on login/landing page)
router.get("/company", getCompanySettings);
router.get("/", getCompanySettings);

// All settings routes require authentication
router.use(authenticate);

/**
 * @section Global Company Settings
 */
router
    .route("/company")
    // Only 'admin' can modify company-wide branding/info
    .put(authorize("admin"), upload.single("logo"), updateCompanySettings);

router
    .route("/company/deactivate")
    .put(authorize("superadmin"), updateCompanyDeactivation);

/**
 * @section Individual User Preferences
 */
router
    .route("/notifications")
    // Any authenticated user can update their own preferences
    .get(getNotificationPrefs)
    .put(updateNotificationPrefs);

/**
 * @section Active Session Management
 */
router.get("/sessions", getActiveSessions);
router.post("/sessions/revoke-others", securityLimiter, revokeOtherSessions);

/**
 * @section Admin Password Override & User Search
 */
router.get("/admin/search-users", authorize("admin"), searchEmployees);
router.post("/admin/change-password", authorize("admin"), securityLimiter, adminPasswordOverride);

router.get('/test', (req, res) => res.send('Settings Router is Connected!'));

module.exports = router;
