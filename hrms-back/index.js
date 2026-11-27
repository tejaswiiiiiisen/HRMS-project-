require('dotenv').config()

// Intercept and silence node-cron missed execution warnings to prevent console noise
const originalWarn = console.warn;
console.warn = function (message, ...args) {
    if (
        typeof message === 'string' &&
        (message.includes('[NODE-CRON]') || message.includes('missed execution') || message.includes('Possible blocking IO'))
    ) {
        return;
    }
    originalWarn.call(console, message, ...args);
};

// Prevent process termination on background operational errors (e.g. AI fallback, push notifications)
process.on('unhandledRejection', (reason) => {
    console.error('⚠️ Unhandled Rejection:', reason?.message || reason);
});
process.on('uncaughtException', (err) => {
    console.error('⚠️ Uncaught Exception:', err?.message || err);
});

const dns = require('node:dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { mongoSanitize } = require('./middlewares/securityMiddleware');
const AppError = require('./utils/AppError');
const globalErrorHandler = require('./middlewares/errorMiddleware');
const express = require('express')
const compression = require('compression')
const mongoose = require('mongoose')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const swaggerUi = require('swagger-ui-express')
const swaggerSpec = require('./config/swagger')
const dashboardRoutes = require('./routes/dashboard');
const noticeRoutes = require('./routes/notice');
const settingsRoutes = require('./routes/settings');
const chatRoutes = require('./routes/chat');
const path = require('path');

const app = express()

// --- ARCHITECTURE UPGRADE: CORS & Cookies ---
app.use(cors({
  origin: function (origin, callback) {
    callback(null, true);
  },
  credentials: true,
}))

app.use(compression())
app.use(express.json({ limit: '50mb' }))
app.use(express.urlencoded({ limit: '50mb', extended: true }))
app.use(cookieParser())
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(mongoSanitize());


const limiter = rateLimit({
  max: process.env.NODE_ENV === 'development' ? 50000 : 1000, // Raised request limit to prevent 429 Too Many Requests blocks during polling calculations
  windowMs: 15 * 60 * 1000, // 15 Minutes in milliseconds
  message: 'Too many requests from this IP, please try again later'
});

// This applies the limiter to ALL API routes.
app.use('/api', limiter);

// Swagger Documentation
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, {
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: 'HRMS API Documentation'
}))

// MongoDB connection
mongoose.set('bufferCommands', true);
mongoose.connect(process.env.MONGO_URI, {
  maxPoolSize: 50,
  minPoolSize: 10,
  serverSelectionTimeoutMS: 5000,
  socketTimeoutMS: 45000,
})
  .then(async () => {
      console.log('MongoDB connected');
      
      if (process.env.NODE_ENV !== 'test') {
          // Seed system roles and permissions
          try {
              const rbacService = require('./services/rbacService');
              await rbacService.seedDefaultRoles();
          } catch (rbacErr) {
              console.error('❌ Failed to run RBAC role seeder:', rbacErr.message);
          }

          // Seed the Chatbot Knowledge Base for RAG semantic search
          try {
              const { seedKnowledgeBase } = require('./seed/knowledgeSeeder');
              await seedKnowledgeBase();
          } catch (seedErr) {
              console.error('❌ Failed to run knowledge base seeder:', seedErr.message);
          }
          
          // Seed Shifts and assign them to existing users
          try {
              const { seedShifts } = require('./seed/shiftSeeder');
              await seedShifts();
          } catch (shiftErr) {
              console.error('❌ Failed to run shift seeder:', shiftErr.message);
          }

          // Seed Asset categories and statuses
          try {
              const { seedAssetMetadata } = require('./seed/assetSeeder');
              await seedAssetMetadata();
          } catch (assetSeedErr) {
              console.error('❌ Failed to run asset metadata seeder:', assetSeedErr.message);
          }
          
          // Seed Holidays
          try {
              const { seedHolidays } = require('./seed/holidaySeeder');
              await seedHolidays();
          } catch (holidaySeedErr) {
              console.error('❌ Failed to run holiday seeder:', holidaySeedErr.message);
          }

          // Auto-Activate & Renew all workspace subscriptions
          try {
              const Customer = require('./models/Customer');
              const tenYears = new Date();
              tenYears.setFullYear(tenYears.getFullYear() + 10);
              const subResult = await Customer.updateMany({}, {
                  $set: {
                      subscriptionStatus: 'Active',
                      expiryDate: tenYears,
                      isFreeTrial: false,
                      trialExpiryDate: null
                  }
              });
              console.log(`⭐ Subscriptions: Activated and updated ${subResult.modifiedCount} workspace(s) until ${tenYears.toDateString()}`);
          } catch (subErr) {
              console.error('❌ Failed to auto-activate subscriptions:', subErr.message);
          }

          // One-time backfill: generate candidateToken for existing InterviewRounds
          try {
              const InterviewRound = require('./models/InterviewRound');
              const crypto = require('crypto');
              const roundsWithoutToken = await InterviewRound.find({
                  $or: [
                      { candidateToken: { $exists: false } },
                      { candidateToken: null },
                      { candidateToken: '' }
                  ]
              });
              if (roundsWithoutToken.length > 0) {
                  for (const round of roundsWithoutToken) {
                      round.candidateToken = crypto.randomUUID();
                      await round.save();
                  }
                  console.log(`✅ Backfilled candidateToken for ${roundsWithoutToken.length} interview round(s).`);
              }
          } catch (backfillErr) {
              console.error('❌ Failed to backfill candidateTokens:', backfillErr.message);
          }
          
          // Auto-cleanup leave requests where the end date is older than 30 days
          const runLeaveCleanup = async () => {
              try {
                  const Leave = require('./models/Leave');
                  const thirtyDaysAgo = new Date();
                  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
                  const result = await Leave.deleteMany({
                      endDate: { $lt: thirtyDaysAgo }
                   });
                  if (result.deletedCount > 0) {
                      console.log(`🧹 Auto-cleanup: Deleted ${result.deletedCount} leave requests older than 30 days.`);
                  }
              } catch (err) {
                  console.error('❌ Auto-cleanup error:', err.message);
              }
          };

          // Run immediately on startup
          runLeaveCleanup();
          // Run every 24 hours
          setInterval(runLeaveCleanup, 24 * 60 * 60 * 1000);

          // Migration: Set hasLoggedIn to true for any existing users
          try {
              const User = require('./models/User');
              const migrationRes = await User.updateMany(
                  { hasLoggedIn: { $exists: false } },
                  { $set: { hasLoggedIn: true } }
              );
              if (migrationRes.modifiedCount > 0) {
                  console.log(`⭐ Migration: Set hasLoggedIn to true for ${migrationRes.modifiedCount} existing users.`);
              }
          } catch (migrationErr) {
              console.error('❌ Failed to run hasLoggedIn migration:', migrationErr.message);
          }

          // Migration: Promote B2B workspace owners to superadmin and seed departments
          try {
              const Customer = require('./models/Customer');
              const User = require('./models/User');
              const Department = require('./models/Department');
              const CompanySettings = require('./models/CompanySettings');
              
              const customers = await Customer.find().lean();
              let promotedCount = 0;
              for (const customer of customers) {
                  const ownerUser = await User.findOne({ email: customer.email.toLowerCase() });
                  if (ownerUser) {
                      let updated = false;
                      if (ownerUser.role !== 'superadmin') {
                          ownerUser.role = 'superadmin';
                          updated = true;
                      }
                      const Company = require('./models/Company');
                      let company = await Company.findOne({
                          $or: [
                              { customerId: customer._id },
                              { email: customer.email.toLowerCase() }
                          ]
                      });

                      if (company) {
                          // Repair customerId link on the Company record if undefined
                          if (!company.customerId || company.customerId.toString() !== customer._id.toString()) {
                              await Company.updateOne({ _id: company._id }, { $set: { customerId: customer._id } });
                          }

                          const companyId = company._id;
                          const customerId = customer._id;

                          // Sync and repair B2B tenant references
                          await CompanySettings.updateMany({ organizationId: customerId }, { $set: { organizationId: companyId } });
                          await Department.updateMany({ organizationId: customerId }, { $set: { organizationId: companyId } });

                          try {
                              const Designation = require('./models/Designation');
                              await Designation.updateMany({ organizationId: customerId }, { $set: { organizationId: companyId } });
                          } catch (err) {}

                          // Sync all employee references
                          await User.updateMany(
                              { organizationId: customerId, role: { $ne: 'superadmin' } },
                              { $set: { organizationId: companyId } }
                          );

                          // Cascade repair to other transactional collections
                          const collectionsToRepair = ['notices', 'leaves', 'policies', 'shifts', 'holidays', 'projects', 'tasks', 'loans', 'assets', 'payrollbatches'];
                          for (const colName of collectionsToRepair) {
                              try {
                                  const col = mongoose.connection.collection(colName);
                                  if (col) {
                                      await col.updateMany({ organizationId: customerId }, { $set: { organizationId: companyId } });
                                  }
                              } catch (err) {}
                          }
                      }

                      const targetOrgId = company ? company._id : customer._id;
                      if (!ownerUser.organizationId || ownerUser.organizationId.toString() !== targetOrgId.toString()) {
                          ownerUser.organizationId = targetOrgId;
                          updated = true;
                      }
                      if (!ownerUser.profile) ownerUser.profile = {};
                      if (!ownerUser.profile.employment) ownerUser.profile.employment = {};
                      if (ownerUser.profile.employment.designation !== 'Workspace Owner / Super Admin') {
                          ownerUser.profile.employment.designation = 'Workspace Owner / Super Admin';
                          updated = true;
                      }
                      if (updated) {
                          await ownerUser.save();
                          promotedCount++;
                      }
                  }
              }
              if (promotedCount > 0) {
                  console.log(`⭐ Migration: Promoted ${promotedCount} workspace owners to superadmin.`);
              }
              
              const settingsList = await CompanySettings.find().lean();
              let deptsMigrated = 0;
              for (const settings of settingsList) {
                  if (settings.organizationId && settings.departments && Array.isArray(settings.departments)) {
                      for (const deptName of settings.departments) {
                          const exists = await Department.findOne({
                              name: new RegExp(`^${deptName.trim()}$`, 'i'),
                              organizationId: settings.organizationId
                          });
                          if (!exists) {
                              await Department.create({
                                  name: deptName.trim(),
                                  organizationId: settings.organizationId,
                                  description: `Migrated from company settings`
                              });
                              deptsMigrated++;
                          }
                      }
                  }
              }
              if (deptsMigrated > 0) {
                  console.log(`⭐ Migration: Migrated ${deptsMigrated} departments to Department collection.`);
              }
          } catch (migErr) {
              console.error('❌ Failed to run RBAC data migrations:', migErr.message);
          }

          // Migration: Drop deprecated month_1_year_1 unique index on payrollbatches
          try {
              const collection = mongoose.connection.collection('payrollbatches');
              await collection.dropIndex('month_1_year_1');
              console.log('🧹 Index Migration: Successfully dropped deprecated month_1_year_1 unique index.');
          } catch (indexErr) {
              // Ignore error if the index doesn't exist (code 27 or IndexNotFound)
              if (indexErr.code !== 27 && indexErr.codeName !== 'IndexNotFound') {
                  console.error('⚠️ Index Migration: Error checking/dropping month_1_year_1 index:', indexErr.message);
              }
          }

          // Initialize Nightly Rolling Payroll Cron Job
          try {
              const payrollCron = require('./services/payrollCronService');
              payrollCron.init();
          } catch (cronErr) {
              console.error('❌ Failed to initialize Payroll Cron:', cronErr.message);
          }

          // Initialize Notification Cron
          try {
              const cronService = require('./services/cronService');
              cronService.init();
          } catch (cronErr) {
              console.error('❌ Failed to initialize Notification Cron:', cronErr.message);
          }
      }
  })
  .catch(err => console.log('MongoDB connection error:', err));

// Mount routes with fallback (both /api and root /) to prevent 404s due to misconfigured NEXT_PUBLIC_API_URL
const mountRoute = (path, router) => {
    app.use(`/api${path}`, router);
    app.use(path, router);
};

mountRoute('/dashboard', dashboardRoutes);
mountRoute('/settings', settingsRoutes);
mountRoute('/roles', require('./routes/role'));
mountRoute('/departments', require('./routes/department'));
mountRoute('/designations', require('./routes/designation'));
mountRoute('/auth', require('./routes/auth'));
mountRoute('/customers', require('./routes/customers'));
mountRoute('/payment', require('./routes/payment'));
mountRoute('/employees', require('./routes/employee'));
mountRoute('/leaves', require('./routes/leave'));
mountRoute('/hr', require('./routes/hr'));
mountRoute('/hr/leaves', require('./routes/hrLeave'));
mountRoute('/admin', require('./routes/admin'));
mountRoute('/admin/leaves', require('./routes/adminLeave'));
mountRoute('/attendance', require('./routes/attendance'));
mountRoute('/projects', require('./routes/project'));
mountRoute('/tasks', require('./routes/task'));
mountRoute('/payroll', require('./routes/payroll'));
mountRoute('/loans', require('./routes/loan'));
mountRoute('/assets', require('./routes/asset'));
mountRoute('/asset-categories', require('./routes/assetCategory'));
mountRoute('/asset-statuses', require('./routes/assetStatus'));
mountRoute('/asset-mapping-templates', require('./routes/assetMappingTemplate'));
mountRoute('/notices', noticeRoutes);
mountRoute('/chat', chatRoutes);
console.log("✅ chat route mounted.")
mountRoute('/policies', require('./routes/policy'));
mountRoute('/shifts', require('./routes/shift'));
mountRoute('/holidays', require('./routes/holiday'));
mountRoute('/recruitment', require('./routes/recruitment'));
mountRoute('/inquiry', require('./routes/inquiry'));
mountRoute('/interviews', require('./modules/interview/interview.routes'));
mountRoute('/ai-interview', require('./modules/aiInterview/aiInterview.routes'));
mountRoute('/notifications', require('./routes/notificationRoutes'));
mountRoute('/ai', require('./routes/ai'));
mountRoute('/notes', require('./routes/note'));
mountRoute('/resignations', require('./routes/resignation'));

// Dev & Testing Routes
const devRoutes = require('./routes/dev');
app.use('/api/dev', devRoutes);
app.use('/dev', devRoutes); // Also support direct fallback mount if NEXT_PUBLIC_API_URL handles it

// Consolidated static uploads route
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use(express.static(path.join(__dirname, 'public')));

// Health check
app.get('/', (req, res) => {
  res.json({
    message: 'HRMS Backend Server is running',
    version: '1.0.0'
  })
})

app.all(/(.*)/, (req, res, next) => {
  next(new AppError(`Can't find ${req.originalUrl} on this server!`, 404));
});

app.use(globalErrorHandler);

// Keep the backend default aligned with the frontend API client (localhost:4000).
const PORT = process.env.PORT || 4000;

let server;
if (process.env.NODE_ENV !== 'test') {
  // Initialize HTTP Server and Socket.IO
  const http = require('http');
  const { Server } = require('socket.io');
  const jwt = require('jsonwebtoken');
  
  const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:3000',
    'http://localhost:5173',
    'http://localhost:5174',
    'http://localhost:5175'
  ];

  server = http.createServer(app);
  const io = new Server(server, {
    cors: {
      origin: allowedOrigins,
      methods: ['GET', 'POST'],
      credentials: true
    }
  });

  // Attach io to app so it can be accessed in controllers/services if needed
  app.set('io', io);

  // Set io for notification service
  const notificationService = require('./services/notificationService');
  notificationService.setIo(io);

  // Socket.IO Authentication Middleware
  io.use((socket, next) => {
    try {
      // Allow passing token via auth object, query, or headers
      const token = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!token) {
        return next(new Error('Authentication error: No token provided'));
      }
      
      const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key';
      const decoded = jwt.verify(token, JWT_SECRET);
      
      socket.user = decoded; // { id, scope, ... }
      next();
    } catch (err) {
      next(new Error('Authentication error: Invalid token'));
    }
  });

  io.on('connection', (socket) => {
    // Join a room specific to this user/customer using their ID
    const userId = socket.user.id || socket.user.userId;
    if (userId) {
      socket.join(userId);
    }
    
    // Also join organization room if present
    const orgId = socket.user.organizationId;
    if (orgId) {
      socket.join(`org_${orgId}`);
    } else if (socket.user.scope === 'customer') {
      // Customer is the organization owner
      socket.join(`org_${userId}`);
    }
    
    socket.on('disconnect', () => {
      // Automatic leave
    });
  });

  server.listen(PORT, () => console.log(`Server & Socket.IO running on port ${PORT}`));
}

module.exports = app;
