const crypto = require('crypto');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const { generateAccessToken, generateRefreshToken, verifyRefreshToken } = require('../utils/jwt');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { getSubscriptionStatusForOrganization } = require('../utils/subscriptionStatus');


// By defining this once, we guarantee Login, Refresh, and Logout ALWAYS match.
const getCookieOptions = (maxAgeMs, isStrict = false) => ({
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax', 
    path: '/', // Ensures cookies apply to the whole site, allowing deletion
    maxAge: maxAgeMs
});

// Secure Scoped Cookie Emitter & Active Generic Cookie Exterminator
const setAuthCookies = (res, accessToken, refreshToken, role) => {
    // Actively clear legacy generic cookies to sweep browser state clean
    res.clearCookie('token', { path: '/' });
    res.clearCookie('role', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });

    const maxAgeAccess = 24 * 60 * 60 * 1000;      // 1 Day
    const maxAgeRefresh = 7 * 24 * 60 * 60 * 1000;  // 7 Days

    // Emit strictly scoped cookies
    res.cookie('hrms_token', accessToken, getCookieOptions(maxAgeAccess));
    res.cookie('hrms_refreshToken', refreshToken, getCookieOptions(maxAgeRefresh, true));
    res.cookie('hrms_role', role.toLowerCase(), getCookieOptions(maxAgeRefresh));
};

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

/**
 * @swagger
 * /auth/register:
 *   post:
 *     summary: Register a new user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/RegisterRequest'
 *     responses:
 *       201:
 *         description: User registered successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       400:
 *         description: Bad request - validation error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Forbidden - insufficient permissions
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.register = asyncHandler(async (req, res, next) => {
    const { name, email, password, role, team, profile, gender, employeeId } = req.body;

    if (!name || !email || !password) {
        throw new AppError('Name, email, and password are required', 400);
    } 

    const sanitizedEmail = email.toLowerCase().trim();
    const normalizedRole = (role || 'employee').toLowerCase();

    const existingUser = await User.findOne({ email: sanitizedEmail });
    if (existingUser) throw new AppError('User with this email already exists', 400);

    // Enforce role creation constraints
    if (!req.user) {
        throw new AppError('Authentication required to register workspace users', 401);
    }

    const creatorRole = req.user.role.toLowerCase();

    if (normalizedRole === 'superadmin') {
        throw new AppError('Cannot create a Super Admin user. Super Admin is assigned strictly on company registration.', 403);
    }

    if (normalizedRole === 'admin') {
        if (creatorRole !== 'superadmin') {
            throw new AppError('Only Super Admin can create Admin users', 403);
        }
    } else if (normalizedRole === 'hr') {
        if (!['superadmin', 'admin'].includes(creatorRole)) {
            throw new AppError('Only Super Admin and Admin can create HR users', 403);
        }
    } else if (normalizedRole === 'employee') {
        if (!['superadmin', 'admin', 'hr'].includes(creatorRole)) {
            throw new AppError('Access Denied: Insufficient privileges to create Employee users', 403);
        }
    } else {
        // Custom dynamic roles check: must have users:create_employee permission or be superadmin/admin
        const rbacService = require('../services/rbacService');
        const hasAccess = await rbacService.checkPermission(req.user.role, req.user.organizationId, 'users:create_employee');
        if (!hasAccess && creatorRole !== 'superadmin') {
            throw new AppError('Access Denied: Insufficient privileges to create custom role users', 403);
        }
    }

    const orgId = req.user ? req.user.organizationId : null;
    let companyName = '';
    if (orgId) {
        const Company = require('../models/Company');
        const company = await Company.findById(orgId);
        if (company) {
            companyName = company.companyName;
        }
    }

    // Verify employee limit
    const { checkEmployeeLimit } = require('../utils/orgLimit');
    if (normalizedRole !== 'admin') {
        await checkEmployeeLimit(orgId);
    }

    const resolvedEmpId = employeeId || `EMP-${Math.floor(1000 + Math.random() * 9000)}`;

    const user = await User.create({ 
        name, email: sanitizedEmail, password, role: normalizedRole,
        organizationId: orgId,
        employeeId: resolvedEmpId,
        profile: {
            personal: { 
                phone: profile?.phone || '', 
                phoneCountryCode: profile?.phoneCountryCode || '',
                alternatePhone: profile?.alternatePhone || '',
                address: profile?.address && typeof profile.address === 'object' ? {
                    addressLine1: profile.address.addressLine1 || '',
                    addressLine2: profile.address.addressLine2 || '',
                    country: profile.address.country || '',
                    countryCode: profile.address.countryCode || '',
                    state: profile.address.state || '',
                    stateCode: profile.address.stateCode || '',
                    city: profile.address.city || '',
                    district: profile.address.district || '',
                    postalCode: profile.address.postalCode || '',
                    landmark: profile.address.landmark || '',
                } : {
                    addressLine1: typeof profile?.address === 'string' ? profile.address : '',
                },
            },
            employment: { 
                department: team || '',
                companyName: companyName
            }
        }, 
        gender,
        hasLoggedIn: true
    });

    const accessToken = generateAccessToken({ 
        id: user._id.toString(),
        userId: user._id.toString(), 
        role: user.role,
        scope: 'hrms'
    });
    const refreshToken = generateRefreshToken({ userId: user._id });
    
    // Store hashed token, IP, and User Agent
    await RefreshToken.create({  
        user: user._id, 
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
    });

    setAuthCookies(res, accessToken, refreshToken, user.role);

    const rbacService = require('../services/rbacService');
    const userJson = user.toJSON();
    userJson.permissions = await rbacService.getRolePermissions(user.role, user.organizationId);

    res.status(201).json({
        success: true,
        message: 'User registered successfully',
        accessToken,
        refreshToken, // Cookieless fallback
        user: userJson
    });
});

/**
 * @swagger
 * /auth/login:
 *   post:
 *     summary: Login user
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/LoginRequest'
 *     responses:
 *       200:
 *         description: Login successful
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/AuthResponse'
 *       401:
 *         description: Invalid credentials
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       403:
 *         description: Account is inactive
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.login = asyncHandler(async (req, res, next) => {
    // Actively purge legacy generic cookies from browser state
    res.clearCookie('token', { path: '/' });
    res.clearCookie('role', { path: '/' });
    res.clearCookie('refreshToken', { path: '/' });

    const { email, password } = req.body;

    if (!email || !password) return next(new AppError('Email and password are required', 400));

    const sanitizedEmail = email.toLowerCase().trim();
    const user = await User.findOne({ email: sanitizedEmail }).select('+password');
    
    if (!user || !(await user.comparePassword(password))) {
        return next(new AppError('Invalid email or password', 401));
    }

    if (!user.isActive) {
        return next(new AppError('Account is inactive', 403));
    }

    if (user.organizationId) {
        const Company = require('../models/Company');
        const company = await Company.findById(user.organizationId).lean();
        if (company && company.isActive === false && user.role.toLowerCase() !== 'superadmin') {
            return next(new AppError('Your organization workspace is deactivated. Please contact your administrator.', 403));
        }
    }

    if (!user.hasLoggedIn) {
        await User.updateOne({ _id: user._id }, { $set: { hasLoggedIn: true } });
        user.hasLoggedIn = true;
    }

    const accessToken = generateAccessToken({ 
        id: user._id.toString(),
        userId: user._id.toString(), 
        role: user.role,
        scope: 'hrms'
    });
    const refreshToken = generateRefreshToken({ userId: user._id });
    
    await RefreshToken.create({ 
        user: user._id, 
        tokenHash: hashToken(refreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        ipAddress: req.ip,
        userAgent: req.headers['user-agent']
    });

    setAuthCookies(res, accessToken, refreshToken, user.role);

    const rbacService = require('../services/rbacService');
    const userJson = user.toJSON();
    userJson.permissions = await rbacService.getRolePermissions(user.role, user.organizationId);
    const subscription = await getSubscriptionStatusForOrganization(user.organizationId);

    res.status(200).json({
        success: true, 
        message: 'Login successful', 
        accessToken,
        refreshToken, // Cookieless fallback
        user: userJson,
        subscription
    });
});

/**
 * @swagger
 * /auth/refresh:
 *   post:
 *     summary: Refresh access token
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required:
 *               - refreshToken
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       200:
 *         description: Token refreshed successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 accessToken:
 *                   type: string
 *       401:
 *         description: Invalid refresh token
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.refreshToken = asyncHandler(async (req, res, next) => {
    const refreshToken = req.cookies?.hrms_refreshToken || req.cookies?.refreshToken || req.body?.refreshToken;
    if (!refreshToken) return next(new AppError('Refresh token is required', 400));

    let decoded;
    try {
        decoded = verifyRefreshToken(refreshToken);
    } catch (err) {
        return next(new AppError('Invalid or expired refresh token', 401));
    }  
    
    // Check against the hashed token in the DB
    const hashedProvidedToken = hashToken(refreshToken);
    const storedToken = await RefreshToken.findOne({ 
        tokenHash: hashedProvidedToken, 
        user: decoded.userId,
        isRevoked: false // Ensure it hasn't been killed
    });

    if (!storedToken) return next(new AppError('Invalid or revoked refresh token', 401));

    const user = await User.findById(decoded.userId);
    if (!user || !user.isActive) return next(new AppError('User not found or inactive', 401));

    const accessToken = generateAccessToken({ 
        id: user._id.toString(),
        userId: user._id.toString(), 
        role: user.role,
        scope: 'hrms'
    });
    res.cookie('hrms_token', accessToken, getCookieOptions(24 * 60 * 60 * 1000));   
    
    res.json({ success: true, accessToken });
});

/**
 * @swagger
 * /auth/logout:
 *   post:
 *     summary: Logout user (revoke refresh token)
 *     tags: [Authentication]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               refreshToken:
 *                 type: string
 *     responses:
 *       200:
 *         description: Logged out successfully
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 message:
 *                   type: string
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.logout = asyncHandler(async (req, res, next) => {
    const refreshToken = req.cookies?.hrms_refreshToken || req.cookies?.refreshToken;

    // Actually revoke the token in the DB so it can't be reused if intercepted
    if (refreshToken) {
        await RefreshToken.findOneAndUpdate(
            { tokenHash: hashToken(refreshToken) },
            { isRevoked: true, revokedAt: new Date(), revokedByIp: req.ip }
        );
    }

    const cookieOptions = {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        path: '/'
    };

    // Purge everything
    res.cookie('hrms_token', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('hrms_refreshToken', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('hrms_role', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('token', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('refreshToken', '', { ...cookieOptions, maxAge: 0 });
    res.cookie('role', '', { ...cookieOptions, maxAge: 0 });

    return res.status(200).json({ success: true, message: 'Logged out successfully' });
});

/**
 * @swagger
 * /auth/profile:
 *   get:
 *     summary: Get current user profile
 *     tags: [Authentication]
 *     security:
 *       - bearerAuth: []
 *     responses:
 *       200:
 *         description: User profile retrieved successfully
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/User'
 *       404:
 *         description: User not found
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 *       500:
 *         description: Internal server error
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/Error'
 */
exports.getProfile = asyncHandler(async (req, res, next) => {
    const user = await User.findById(req.user.id);
    if (!user) return next(new AppError('User not found', 404));
    
    // Add companyName to profile.employment for existing users if missing
    if (user.organizationId) {
        if (!user.profile) user.profile = {};
        if (!user.profile.employment) user.profile.employment = {};
        if (!user.profile.employment.companyName) {
            const Company = require('../models/Company');
            const company = await Company.findById(user.organizationId).lean();
            if (company) {
                user.profile.employment.companyName = company.companyName;
                await User.updateOne(
                    { _id: user._id },
                    { $set: { 'profile.employment.companyName': company.companyName } }
                );
            }
        }
    }
    
    const rbacService = require('../services/rbacService');
    const userJson = user.toJSON();
    userJson.permissions = await rbacService.getRolePermissions(user.role, user.organizationId);

    res.json({ success: true, user: userJson });
});

const validatePasswordStrength = (password) => {
    const minLength = 8;
    const hasUppercase = /[A-Z]/.test(password);
    const hasSpecialChar = /[^A-Za-z0-9]/.test(password);
    return password.length >= minLength && hasUppercase && hasSpecialChar;
};

// @desc    Update password for logged-in user
// @route   PATCH /api/auth/update-password
// @access  Private
exports.updatePassword = asyncHandler(async (req, res, next) => {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
        return next(new AppError('Current password and new password are required', 400));
    }

    const user = await User.findById(req.user.id).select('+password');
    if (!user) return next(new AppError('User not found', 404));

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
        return next(new AppError('Wrong current password', 401));
    }

    if (!validatePasswordStrength(newPassword)) {
        return next(new AppError('Password must be at least 8 characters, include at least 1 uppercase letter and 1 special character.', 400));
    }

    user.password = newPassword;
    user.mustChangePassword = false;
    await user.save();

    res.status(200).json({
        success: true,
        message: 'Password Updated Successfully'
    });
});