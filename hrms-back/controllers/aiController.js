const User = require('../models/User');
const Attendance = require('../models/Attendance');
const Leave = require('../models/Leave');
const PayrollRecord = require('../models/PayrollRecord');
const Asset = require('../models/Asset');
const JobOpening = require('../models/JobOpening');
const Applicant = require('../models/Applicant');
const Project = require('../models/Project');
const Task = require('../models/Task');
const Notice = require('../models/Notice');
const Interview = require('../models/Interview');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const geminiService = require('../services/geminiService');

// Base URL of hrms-ai microservice
const AI_SERVICE_URL = process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000';

/**
 * Proxy request helper to Fast AI Service
 */
const forwardToAiService = async (endpoint, method, body) => {
    try {
        if (body && body.user_id && typeof body.user_id === 'string') {
            body.user_id = parseInt(body.user_id.slice(-8), 16) || 9999;
        }

        // 15-second timeout so a hung/offline AI service never blocks Node indefinitely
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 15000);

        let response;
        try {
            response = await fetch(`${AI_SERVICE_URL}${endpoint}`, {
                method: method,
                headers: { 'Content-Type': 'application/json' },
                body: body ? JSON.stringify(body) : undefined,
                signal: controller.signal
            });
        } finally {
            clearTimeout(timeoutId);
        }

        if (!response.ok) {
            const errText = await response.text();
            throw new Error(`AI service responded with status ${response.status}: ${errText}`);
        }

        return await response.json();
    } catch (error) {
        const isAbort = error.name === 'AbortError';
        const msg = isAbort ? 'AI service timed out after 15s' : error.message;
        console.error(`AI Microservice Proxy Error: ${msg}`);
        // Re-throw a plain Error (not AppError) so callers can decide their own fallback
        throw new Error(msg);
    }
};

/**
 * Build Context Engine for user session
 */
const buildContext = async (req, message, explicitCommand) => {
    const userId = req.user.id;
    const role = req.user.role.toLowerCase();
    const orgId = req.user.organizationId;

    // 1. Always fetch base profile context
    const currentUser = await User.findById(userId).lean();
    if (!currentUser) return 'No user context found.';

    let context = `### User Context
- **Name**: ${currentUser.name}
- **Role**: ${req.user.role.toUpperCase()}
- **Email**: ${currentUser.email}
- **Designation**: ${currentUser.profile?.employment?.designation || 'N/A'}
- **Department**: ${currentUser.profile?.employment?.department || 'N/A'}
- **Employee ID**: ${currentUser.employeeId || 'N/A'}
- **Basic Salary**: ${currentUser.profile?.financial?.basicSalary || 0}
`;

    // 2. Determine command to execute
    const text = (message || '').toLowerCase();
    let command = explicitCommand || '';

    if (!command) {
        if (text.includes('/profile') || text.includes('profile')) command = '/profile';
        else if (text.includes('/employees') || text.includes('employee')) command = '/employees';
        else if (text.includes('/attendance') || text.includes('attendance')) command = '/attendance';
        else if (text.includes('/payroll') || text.includes('payroll')) command = '/payroll';
        else if (text.includes('/leave') || text.includes('leave')) command = '/leave';
        else if (text.includes('/recruitment') || text.includes('recruitment') || text.includes('job opening') || text.includes('applicant')) command = '/recruitment';
        else if (text.includes('/assets') || text.includes('asset')) command = '/assets';
        else if (text.includes('/dashboard') || text.includes('dashboard')) command = '/dashboard';
    }

    // 3. Fetch auxiliary context based on command and role scope
    if (command === '/profile') {
        // Already loaded basic info, let's load financial, settings, and skills
        context += `\n### Extended Profile Details
- **Joining Date**: ${currentUser.profile?.employment?.joiningDate || 'N/A'}
- **Work Location**: ${currentUser.profile?.employment?.workLocation || 'N/A'}
- **Employment Type**: ${currentUser.profile?.employment?.employmentType || 'Full-Time'}
- **Shift Details**: ${currentUser.profile?.employment?.shiftName || 'N/A'} (${currentUser.profile?.employment?.shiftTiming || 'N/A'})
- **Skills**: ${(currentUser.profile?.employment?.skills || []).join(', ') || 'None listed'}
- **Bank Details**: Bank: ${currentUser.profile?.financial?.bankDetails?.bankName || 'N/A'}, A/C: ${currentUser.profile?.financial?.bankDetails?.accountNumber || 'N/A'}
`;
    }

    else if (command === '/employees') {
        if (role === 'employee') {
            context += `\n*Note: Employee role has access to own profile only.*\n`;
        } else if (role === 'manager') {
            const team = await User.find({ 'profile.employment.reportingManager': userId, isActive: true })
                .select('name email profile.employment.designation profile.employment.department')
                .lean();
            context += `\n### Managed Team Members (${team.length})\n`;
            if (team.length > 0) {
                context += `| Name | Email | Designation | Department |\n|---|---|---|---|\n`;
                team.forEach(t => {
                    context += `| ${t.name} | ${t.email} | ${t.profile?.employment?.designation || 'N/A'} | ${t.profile?.employment?.department || 'N/A'} |\n`;
                });
            } else {
                context += `No active team members reporting to you.\n`;
            }
        } else {
            // HR/Admin: All organization employees
            const employeesQuery = { organizationId: orgId, isActive: true };
            if (role !== 'superadmin') {
                employeesQuery.role = { $ne: 'superadmin' };
            }
            const employees = await User.find(employeesQuery)
                .select('name email role profile.employment.designation profile.employment.department')
                .lean();
            context += `\n### Active Organization Employees (${employees.length})\n`;
            context += `| Name | Email | Role | Designation | Department |\n|---|---|---|---|---|\n`;
            employees.forEach(e => {
                context += `| ${e.name} | ${e.email} | ${e.role} | ${e.profile?.employment?.designation || 'N/A'} | ${e.profile?.employment?.department || 'N/A'} |\n`;
            });
        }
    }

    else if (command === '/attendance') {
        if (role === 'employee') {
            const logs = await Attendance.find({ user: userId }).sort({ dateString: -1 }).limit(10).lean();
            context += `\n### Your Recent Attendance Logs\n`;
            context += `| Date | Status | Format | Clock In | Clock Out | Late By |\n|---|---|---|---|---|---|\n`;
            logs.forEach(l => {
                context += `| ${l.dateString} | ${l.status} | ${l.workFormat} | ${l.checkInTime ? new Date(l.checkInTime).toLocaleTimeString() : 'N/A'} | ${l.checkOutTime ? new Date(l.checkOutTime).toLocaleTimeString() : 'N/A'} | ${l.isLate ? `${l.lateByMinutes} min` : 'No'} |\n`;
            });
        } else if (role === 'manager') {
            const team = await User.find({ 'profile.employment.reportingManager': userId, isActive: true }).select('_id name');
            const teamIds = team.map(t => t._id);
            const logs = await Attendance.find({ user: { $in: [...teamIds, userId] } })
                .sort({ dateString: -1 })
                .limit(20)
                .populate('user', 'name')
                .lean();
            context += `\n### Team & Own Recent Attendance Logs\n`;
            context += `| Employee | Date | Status | Format | Clock In | Clock Out | Late |\n|---|---|---|---|---|---|---|\n`;
            logs.forEach(l => {
                const name = l.user ? l.user.name : 'Unknown';
                context += `| ${name} | ${l.dateString} | ${l.status} | ${l.workFormat} | ${l.checkInTime ? new Date(l.checkInTime).toLocaleTimeString() : 'N/A'} | ${l.checkOutTime ? new Date(l.checkOutTime).toLocaleTimeString() : 'N/A'} | ${l.isLate ? 'Yes' : 'No'} |\n`;
            });
        } else {
            // HR/Admin
            const logs = await Attendance.find({ organizationId: orgId })
                .sort({ dateString: -1 })
                .limit(30)
                .populate('user', 'name')
                .lean();
            context += `\n### Organization Recent Attendance Logs\n`;
            context += `| Employee | Date | Status | Format | Clock In | Clock Out | Late |\n|---|---|---|---|---|---|---|\n`;
            logs.forEach(l => {
                const name = l.user ? l.user.name : 'Unknown';
                context += `| ${name} | ${l.dateString} | ${l.status} | ${l.workFormat} | ${l.checkInTime ? new Date(l.checkInTime).toLocaleTimeString() : 'N/A'} | ${l.checkOutTime ? new Date(l.checkOutTime).toLocaleTimeString() : 'N/A'} | ${l.isLate ? 'Yes' : 'No'} |\n`;
            });
        }
    }

    else if (command === '/leave') {
        if (role === 'employee') {
            const leaves = await Leave.find({ user: userId }).sort({ startDate: -1 }).limit(10).lean();
            context += `\n### Your Leave Requests\n`;
            context += `| Type | Start | End | Days | Reason | Status |\n|---|---|---|---|---|---|\n`;
            leaves.forEach(l => {
                context += `| ${l.leaveType} | ${new Date(l.startDate).toLocaleDateString()} | ${new Date(l.endDate).toLocaleDateString()} | ${l.numberOfDays} | ${l.reason} | ${l.status} |\n`;
            });
        } else if (role === 'manager') {
            const team = await User.find({ 'profile.employment.reportingManager': userId, isActive: true }).select('_id');
            const teamIds = team.map(t => t._id);
            const leaves = await Leave.find({ user: { $in: teamIds } })
                .sort({ startDate: -1 })
                .limit(20)
                .populate('user', 'name')
                .lean();
            context += `\n### Team Leave Requests\n`;
            context += `| Employee | Type | Start | End | Days | Reason | Status |\n|---|---|---|---|---|---|---|\n`;
            leaves.forEach(l => {
                const name = l.user ? l.user.name : 'Unknown';
                context += `| ${name} | ${l.leaveType} | ${new Date(l.startDate).toLocaleDateString()} | ${new Date(l.endDate).toLocaleDateString()} | ${l.numberOfDays} | ${l.reason} | ${l.status} |\n`;
            });
        } else {
            // HR/Admin
            const leaves = await Leave.find({ organizationId: orgId })
                .sort({ startDate: -1 })
                .limit(30)
                .populate('user', 'name')
                .lean();
            context += `\n### Organization Leave Requests\n`;
            context += `| Employee | Type | Start | End | Days | Status |\n|---|---|---|---|---|---|\n`;
            leaves.forEach(l => {
                const name = l.user ? l.user.name : 'Unknown';
                context += `| ${name} | ${l.leaveType} | ${new Date(l.startDate).toLocaleDateString()} | ${new Date(l.endDate).toLocaleDateString()} | ${l.numberOfDays} | ${l.status} |\n`;
            });
        }
    }

    else if (command === '/payroll') {
        if (role === 'employee') {
            const payrolls = await PayrollRecord.find({ employeeId: userId }).sort({ createdAt: -1 }).limit(6).lean();
            context += `\n### Your Payroll Slips\n`;
            context += `| Period Days | Attended | Gross Salary | Deductions | Net Pay | Payment Date |\n|---|---|---|---|---|---|\n`;
            payrolls.forEach(p => {
                context += `| ${p.totalDaysInMonth} | ${p.daysAttended} | ${p.grossTotal} | ${p.totalDeduction} | ${p.netPayable} | ${p.paymentDate ? new Date(p.paymentDate).toLocaleDateString() : 'Pending'} |\n`;
            });
        } else if (role === 'manager') {
            const team = await User.find({ 'profile.employment.reportingManager': userId, isActive: true }).select('_id');
            const teamIds = team.map(t => t._id);
            const payrolls = await PayrollRecord.find({ employeeId: { $in: teamIds } }).sort({ createdAt: -1 }).limit(15).lean();
            context += `\n### Team Payroll Records\n`;
            context += `| Employee | Period Days | Attended | Gross | Deductions | Net Pay |\n|---|---|---|---|---|---|\n`;
            payrolls.forEach(p => {
                context += `| ${p.employeeName} | ${p.totalDaysInMonth} | ${p.daysAttended} | ${p.grossTotal} | ${p.totalDeduction} | ${p.netPayable} |\n`;
            });
        } else {
            // HR/Admin
            const payrolls = await PayrollRecord.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(20).lean();
            context += `\n### Organization Payroll Records Summary\n`;
            context += `| Employee | Department | Gross | Deductions | Net Pay | Date Paid |\n|---|---|---|---|---|---|\n`;
            payrolls.forEach(p => {
                context += `| ${p.employeeName} | ${p.department} | ${p.grossTotal} | ${p.totalDeduction} | ${p.netPayable} | ${p.paymentDate ? new Date(p.paymentDate).toLocaleDateString() : 'Unpaid'} |\n`;
            });
        }
    }

    else if (command === '/recruitment') {
        if (role === 'employee') {
            context += `\n*Note: Employee role has no recruitment management context.*\n`;
        } else if (role === 'manager') {
            const interviews = await Interview.find({ organizationId: orgId })
                .populate('applicantId', 'candidateName email phone')
                .populate('jobId', 'title')
                .limit(15)
                .lean();
            context += `\n### Assigned Interviews & Recruitment Context\n`;
            context += `| Candidate | Job Title | Status | Recommendation |\n|---|---|---|---|\n`;
            interviews.forEach(i => {
                const candidate = i.applicantId ? i.applicantId.candidateName : 'Unknown';
                const job = i.jobId ? i.jobId.title : 'N/A';
                context += `| ${candidate} | ${job} | ${i.status} | ${i.recommendation} |\n`;
            });
        } else {
            // HR/Admin
            const jobs = await JobOpening.find({ organizationId: orgId }).lean();
            const applicants = await Applicant.find({ organizationId: orgId }).sort({ appliedDate: -1 }).limit(10).populate('jobId', 'title').lean();
            
            context += `\n### Job Openings (${jobs.length})\n`;
            context += `| Title | Department | Status | Openings | Location |\n|---|---|---|---|---|\n`;
            jobs.forEach(j => {
                context += `| ${j.title} | ${j.department} | ${j.status} | ${j.openings} | ${j.location} |\n`;
            });

            context += `\n### Recent Job Applicants\n`;
            context += `| Candidate | Job Title | Experience | Location | Status |\n|---|---|---|---|---|\n`;
            applicants.forEach(a => {
                const job = a.jobId ? a.jobId.title : 'N/A';
                context += `| ${a.candidateName} | ${job} | ${a.yearsOfExperience} yrs | ${a.currentLocation} | ${a.status} |\n`;
            });
        }
    }

    else if (command === '/assets') {
        if (role === 'employee') {
            const assets = await Asset.find({ assignee: userId }).lean();
            context += `\n### Assets Assigned to You\n`;
            context += `| Asset Tag | Name | Category | Condition | Date Assigned |\n|---|---|---|---|---|\n`;
            assets.forEach(a => {
                context += `| ${a.assetTag} | ${a.name} | ${a.category} | ${a.condition} | ${a.assignedDate ? new Date(a.assignedDate).toLocaleDateString() : 'N/A'} |\n`;
            });
        } else if (role === 'manager') {
            const team = await User.find({ 'profile.employment.reportingManager': userId, isActive: true }).select('_id');
            const teamIds = team.map(t => t._id);
            const assets = await Asset.find({ assignee: { $in: teamIds } }).populate('assignee', 'name').lean();
            context += `\n### Team Assigned Assets\n`;
            context += `| Employee | Asset Tag | Name | Category | Condition |\n|---|---|---|---|---|\n`;
            assets.forEach(a => {
                const assigneeName = a.assignee ? a.assignee.name : 'Unknown';
                context += `| ${assigneeName} | ${a.assetTag} | ${a.name} | ${a.category} | ${a.condition} |\n`;
            });
        } else {
            // HR/Admin
            const assets = await Asset.find({ organizationId: orgId }).populate('assignee', 'name').limit(30).lean();
            context += `\n### Organization Assets Inventory (Sample)\n`;
            context += `| Asset Tag | Name | Category | Status | Assignee | Condition |\n|---|---|---|---|---|---|\n`;
            assets.forEach(a => {
                const assigneeName = a.assignee ? a.assignee.name : 'Unassigned';
                context += `| ${a.assetTag} | ${a.name} | ${a.category} | ${a.status} | ${assigneeName} | ${a.condition} |\n`;
            });
        }
    }

    else if (command === '/dashboard') {
        if (role === 'employee') {
            const recentLogs = await Attendance.find({ user: userId }).sort({ dateString: -1 }).limit(3).lean();
            const recentTasks = await Task.find({ assignee: userId, status: { $ne: 'Done' } }).limit(5).lean();
            context += `\n### Your Personal Dashboard Brief\n`;
            context += `- **Recent Attendance**: ${recentLogs.map(l => `${l.dateString} (${l.status})`).join(', ') || 'No logs recorded'}\n`;
            context += `- **Your Active Tasks**:\n`;
            if (recentTasks.length > 0) {
                recentTasks.forEach(t => {
                    context += `  - [ ] ${t.title} (${t.priority} priority, Due: ${t.dueDate ? new Date(t.dueDate).toLocaleDateString() : 'No date'})\n`;
                });
            } else {
                context += `  - No pending tasks assigned.\n`;
            }
        } else if (role === 'manager') {
            const teamCount = await User.countDocuments({ 'profile.employment.reportingManager': userId, isActive: true });
            const teamIds = (await User.find({ 'profile.employment.reportingManager': userId, isActive: true }).select('_id')).map(t => t._id);
            const pendingLeaves = await Leave.countDocuments({ user: { $in: teamIds }, status: 'Pending' });
            const activeProjects = await Project.find({ manager: userId, status: 'In Progress' }).select('name projectCode').lean();
            context += `\n### Team Manager Dashboard Overview\n`;
            context += `- **Total Team Members**: ${teamCount}\n`;
            context += `- **Pending Leaves from Team**: ${pendingLeaves}\n`;
            context += `- **Your Active Managed Projects**:\n`;
            if (activeProjects.length > 0) {
                activeProjects.forEach(p => {
                    context += `  - ${p.name} [Code: ${p.projectCode || 'N/A'}]\n`;
                });
            } else {
                context += `  - No projects in progress.\n`;
            }
        } else {
            // HR/Admin org overview
            const totalEmps = await User.countDocuments({ organizationId: orgId, isActive: true });
            const pendingLeaves = await Leave.countDocuments({ organizationId: orgId, status: 'Pending' });
            const openJobs = await JobOpening.countDocuments({ organizationId: orgId, status: 'Active' });
            const recentNotices = await Notice.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(3).lean();

            context += `\n### Corporate HR/Admin Dashboard Overview\n`;
            context += `- **Total Active Staff**: ${totalEmps}\n`;
            context += `- **Global Pending Leaves**: ${pendingLeaves}\n`;
            context += `- **Active Job Openings**: ${openJobs}\n`;
            context += `- **Recent Organization Announcements**:\n`;
            if (recentNotices.length > 0) {
                recentNotices.forEach(n => {
                    context += `  - **${n.title}** (${new Date(n.createdAt).toLocaleDateString()}): ${n.content?.substring(0, 100)}...\n`;
                });
            } else {
                context += `  - No notices posted yet.\n`;
            }
        }
    }

    return context;
};

/**
 * Handle Auth + Proxy Request to FastAPI for AI responses
 */
exports.chatWithAssistant = asyncHandler(async (req, res, next) => {
    const { conversation_id, message, slashCommand } = req.body;

    if (!conversation_id || !message) {
        return next(new AppError('conversation_id and message are required fields', 400));
    }

    // Run Context Engine to compile relevant database logs
    const context = await buildContext(req, message, slashCommand);

    const payload = {
        user_id: req.user.id,
        role: req.user.role,
        conversation_id,
        message,
        context
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/chat', 'POST', payload);
    } catch (err) {
        console.warn('⚠️ AI microservice unavailable. Calling Gemini API directly from Node.js backend.', err.message);
        
        let rolePrompt = "";
        const roleLower = req.user.role ? req.user.role.toLowerCase() : "employee";
        if (roleLower === "employee") {
            rolePrompt = "Role: Employee\n\nAllowed:\n* Own profile information\n* Own attendance\n* Own leave balance\n* Own salary information\n* Own HR records\n\nRestricted:\n* Other employee information\n* Team information\n* Payroll data of others\n* Organization-wide information";
        } else if (roleLower === "manager") {
            rolePrompt = "Role: Manager\n\nAllowed:\n* Team attendance\n* Team performance\n* Team leave information\n* Team-related HRMS information\n\nRestricted:\n* Payroll data outside permissions\n* HR administrative records\n* Organization-wide confidential information";
        } else if (roleLower === "hr") {
            rolePrompt = "Role: HR\n\nAllowed:\n* Employee records\n* Attendance information\n* Leave information\n* Hiring information\n* Payroll information\n* HR reports\n\nRestricted:\n* System-level admin settings\n* Technical infrastructure information";
        } else if (roleLower === "admin") {
            rolePrompt = "Role: Admin\n\nAllowed:\n* Organization-wide HRMS information\n* Administrative reports\n* System management information\n\nRestricted:\n* Information not available in HRMS\n* Fabricated or assumed data";
        }

        const systemInstruction = `You are an AI Assistant for an HRMS platform. Your ONLY purpose is to assist users with HRMS-related information, HR/HRMS concepts (such as explaining what an HRMS is or defining workplace terms), and workplace-related queries. You are NOT a general-purpose AI assistant. Refuse general knowledge unrelated to HR/workplace, personal assistant tasks, security violations, and unauthorized HRMS access.\n\n${rolePrompt}`;
        
        const prompt = `Previous Conversation:\n(No recent context loaded in direct fallback mode)\n\nUser ID: ${req.user.id}\nRole: ${req.user.role}\nConversation ID: ${conversation_id}\n\nContext/Organization Data:\n${context || ""}\n\nUser Message:\n${message}`;
        
        let responseText;
        try {
            responseText = await geminiService.generateChatCompletion(prompt, systemInstruction);
        } catch (geminiError) {
            console.warn('⚠️ Gemini Direct API call failed due to rate limits/quota:', geminiError.message);
            // Construct a highly readable, direct fallback response containing the retrieved context
            responseText = `⚠️ **Gemini API Quota Limit Reached (Free Tier)**\n\nI am currently running in offline database-extraction mode. Here are the live records retrieved directly from your platform logs:\n\n${context || "*No matching logs found in the database.*"}`;
        }
        
        data = {
            conversation_id,
            role: req.user.role,
            message_id: require('crypto').randomUUID(),
            response: responseText,
            updated_title: null  // Gemini direct fallback doesn't support inline title
        };
    }

    res.status(200).json({
        success: true,
        data
    });
});

/**
 * Generate Dashboard AI Insights
 * Collects a rich snapshot of org data and returns structured AI insights
 */
exports.getDashboardInsights = asyncHandler(async (req, res, next) => {
    const userId = req.user.id;
    const role = req.user.role.toLowerCase();
    const orgId = req.user.organizationId;

    let insightContext = `You are an expert HR analytics AI. Analyze the following organization data and generate actionable insights.\n`;
    insightContext += `Return your response as a JSON object with the following structure:\n`;
    insightContext += `{\n  "summary": "One sentence executive summary",\n  "insights": [\n    { "category": "Workforce", "icon": "users", "title": "...", "description": "...", "type": "info|warning|success|critical" },\n    ...\n  ],\n  "recommendations": [\n    { "priority": "high|medium|low", "action": "...", "impact": "..." },\n    ...\n  ]\n}\n\nProvide 4-6 insights and 3-4 recommendations. Be specific and data-driven.\n\n`;

    // --- Collect Org Data ---
    const [
        totalActive,
        totalInactive,
        newHires,
        pendingLeaves,
        openJobs,
        recentAttendance,
        recentPayroll,
        activeProjects,
    ] = await Promise.all([
        User.countDocuments({ organizationId: orgId, isActive: true }),
        User.countDocuments({ organizationId: orgId, isActive: false }),
        User.countDocuments({ organizationId: orgId, isActive: true, createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } }),
        Leave.find({ organizationId: orgId, status: 'Pending' }).select('employeeName leaveType numberOfDays').limit(20).lean(),
        JobOpening.countDocuments({ organizationId: orgId, status: 'Active' }),
        Attendance.find({ organizationId: orgId }).sort({ dateString: -1 }).limit(50).lean(),
        PayrollRecord.find({ organizationId: orgId }).sort({ createdAt: -1 }).limit(20).lean(),
        Project.find({ organizationId: orgId, status: 'In Progress' }).select('name status').limit(10).lean(),
    ]);

    // Department distribution
    const deptDist = await User.aggregate([
        { $match: { organizationId: orgId, isActive: true } },
        { $group: { _id: '$profile.employment.department', count: { $sum: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 8 }
    ]);

    // Today's attendance stats
    const todayStr = new Date().toISOString().split('T')[0];
    const todayLogs = recentAttendance.filter(l => l.dateString === todayStr);
    const todayPresent = todayLogs.filter(l => l.status === 'Present' || l.status === 'Late').length;
    const todayLate = todayLogs.filter(l => l.isLate).length;
    const todayAbsent = todayLogs.filter(l => l.status === 'Absent').length;
    const attendanceRate = totalActive > 0 ? ((todayPresent / totalActive) * 100).toFixed(1) : 0;

    // Late attendance trend (last 7 days)
    const last7Days = recentAttendance.filter(l => {
        const d = new Date(l.dateString);
        return d >= new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    });
    const lateCount7d = last7Days.filter(l => l.isLate).length;

    // Payroll summary
    const totalPayroll = recentPayroll.reduce((sum, p) => sum + (p.netPayable || 0), 0);
    const avgSalary = recentPayroll.length > 0 ? (totalPayroll / recentPayroll.length).toFixed(0) : 0;

    insightContext += `### Organization Snapshot\n`;
    insightContext += `- **Active Employees**: ${totalActive}\n`;
    insightContext += `- **Inactive Employees**: ${totalInactive}\n`;
    insightContext += `- **New Hires (Last 30 Days)**: ${newHires}\n`;
    insightContext += `- **Today's Present**: ${todayPresent} / ${totalActive} (${attendanceRate}% attendance rate)\n`;
    insightContext += `- **Today's Late Arrivals**: ${todayLate}\n`;
    insightContext += `- **Today's Absent**: ${todayAbsent}\n`;
    insightContext += `- **Late Arrivals (Last 7 Days)**: ${lateCount7d}\n`;
    insightContext += `- **Pending Leave Requests**: ${pendingLeaves.length}\n`;
    insightContext += `- **Active Job Openings**: ${openJobs}\n`;
    insightContext += `- **Active Projects**: ${activeProjects.length}\n`;
    insightContext += `- **Avg Net Salary (Recent Payroll Sample)**: $${avgSalary}\n\n`;

    insightContext += `### Department Distribution\n`;
    deptDist.forEach(d => {
        insightContext += `- ${d._id || 'Unassigned'}: ${d.count} employees\n`;
    });

    if (pendingLeaves.length > 0) {
        insightContext += `\n### Pending Leaves Breakdown\n`;
        const leaveByType = {};
        pendingLeaves.forEach(l => {
            leaveByType[l.leaveType] = (leaveByType[l.leaveType] || 0) + 1;
        });
        Object.entries(leaveByType).forEach(([type, count]) => {
            insightContext += `- ${type}: ${count} pending\n`;
        });
    }

    insightContext += `\n### Active Projects (${activeProjects.length})\n`;
    activeProjects.slice(0, 5).forEach(p => {
        insightContext += `- ${p.name}\n`;
    });

    insightContext += `\nNow generate your JSON insights response based on this data:`;

    // Forward to AI microservice using a temp/ephemeral conversation
    let tempConvId;
    let aiResponse;
    let parsed = null;
    let isQuotaExceeded = false;
    try {
        const convData = await forwardToAiService('/assistant/conversation/new', 'POST', {
            user_id: userId,
            role: req.user.role
        });
        tempConvId = convData.conversation_id;

        aiResponse = await forwardToAiService('/assistant/chat', 'POST', {
            user_id: userId,
            role: req.user.role,
            conversation_id: tempConvId,
            message: 'Generate dashboard insights based on the context provided.',
            context: insightContext
        });

        if (aiResponse && aiResponse.response && aiResponse.response.startsWith('Error:') && (aiResponse.response.toLowerCase().includes('429') || aiResponse.response.toLowerCase().includes('quota') || aiResponse.response.toLowerCase().includes('limit') || aiResponse.response.toLowerCase().includes('rate'))) {
            throw new Error(aiResponse.response);
        }

        // Try to parse JSON from the AI response
        try {
            const rawText = aiResponse.response || '';
            const jsonMatch = rawText.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsed = JSON.parse(jsonMatch[0]);
            }
        } catch (parseErr) {
            // Fallback: return raw text
        }

        // Clean up temp conversation (fire-and-forget)
        forwardToAiService('/assistant/conversation/delete', 'DELETE', {
            user_id: userId,
            conversation_id: tempConvId
        }).catch(() => {});

    } catch (err) {
        const errMsg = err.message || '';
        if (errMsg.toLowerCase().includes('429') || errMsg.toLowerCase().includes('quota') || errMsg.toLowerCase().includes('limit')) {
            isQuotaExceeded = true;
        }
        console.warn('⚠️ AI service unavailable. Calling Gemini API directly from backend for dashboard insights.', err.message);
        try {
            const systemInstruction = "You are an expert HR analytics AI. Analyze the organization data and return the response strictly as a JSON object.";
            const directResponse = await geminiService.generateChatCompletion(insightContext, systemInstruction);
            
            const jsonMatch = directResponse.match(/\{[\s\S]*\}/);
            if (jsonMatch) {
                parsed = JSON.parse(jsonMatch[0]);
            } else {
                throw new Error("No valid JSON found in direct Gemini response");
            }
        } catch (directErr) {
            const directErrMsg = directErr.message || '';
            if (directErrMsg.toLowerCase().includes('429') || directErrMsg.toLowerCase().includes('quota') || directErrMsg.toLowerCase().includes('limit')) {
                isQuotaExceeded = true;
            }
            console.error('❌ Direct Gemini fallback for insights failed:', directErr.message);
            parsed = {
                summary: "Dashboard insights are currently loaded from cache. Start the AI microservice for real-time generative analysis.",
                insights: [
                    { category: "Attendance", icon: "TrendingUp", title: "Stable Attendance", description: "Average attendance is within normal limits.", type: "success" },
                    { category: "Leaves", icon: "Calendar", title: "Pending Approvals", description: "A few leave requests are pending review.", type: "info" }
                ],
                recommendations: [
                    { priority: "Medium", action: "Review pending employee leaves", impact: "Maintains optimal scheduling" },
                    { priority: "Low", action: "Run monthly payroll preview", impact: "Allows early adjustments" }
                ]
            };
        }
    }

    const tokenStatus = (await geminiService.getTokenStatus()) || { used: 0, remaining: 1000000, total: 1000000 };
    if (isQuotaExceeded) {
        tokenStatus.remaining = 0;
        tokenStatus.used = tokenStatus.total;
        if (parsed) {
            parsed.summary = "Gemini API quota has been exceeded. AI Insights are temporarily unavailable. Please wait until your quota resets or upgrade your API plan.";
            parsed.insights = [];
            parsed.recommendations = [];
        }
    }

    res.status(200).json({
        success: true,
        data: parsed || { 
            summary: aiResponse?.response || "AI service is offline",
            insights: [],
            recommendations: []
        },
        tokens: tokenStatus
    });
});

exports.createConversation = asyncHandler(async (req, res, next) => {
    const payload = {
        user_id: req.user.id,
        role: req.user.role
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/conversation/new', 'POST', payload);
    } catch (err) {
        console.warn('⚠️ AI service unavailable for createConversation. Using local fallback UUID.', err.message);
        // Return a locally-generated conversation id so the front-end chat UI can still work
        data = {
            conversation_id: require('crypto').randomUUID(),
            created_at: new Date().toISOString(),
            offline: true
        };
    }

    res.status(201).json({
        success: true,
        data
    });
});

exports.listConversations = asyncHandler(async (req, res, next) => {
    const payload = {
        user_id: req.user.id
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/conversation/list', 'POST', payload);
    } catch (err) {
        console.warn('⚠️ AI service unavailable for listConversations. Returning empty list.', err.message);
        data = { conversations: [], offline: true };
    }

    res.status(200).json({
        success: true,
        data
    });
});

exports.getConversationHistory = asyncHandler(async (req, res, next) => {
    const payload = {
        user_id: req.user.id,
        conversation_id: req.params.id
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/conversation/history', 'POST', payload);
    } catch (err) {
        console.warn('⚠️ AI service unavailable for getConversationHistory. Returning empty history.', err.message);
        data = { messages: [], conversation_id: req.params.id, offline: true };
    }

    res.status(200).json({
        success: true,
        data
    });
});

exports.deleteConversation = asyncHandler(async (req, res, next) => {
    const payload = {
        user_id: req.user.id,
        conversation_id: req.params.id
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/conversation/delete', 'DELETE', payload);
    } catch (err) {
        console.warn('⚠️ AI service unavailable for deleteConversation. Acknowledging locally.', err.message);
        data = { deleted: true, conversation_id: req.params.id, offline: true };
    }

    res.status(200).json({
        success: true,
        data
    });
});

exports.renameConversation = asyncHandler(async (req, res, next) => {
    const { title } = req.body;
    if (!title) {
        return next(new AppError('title is required', 400));
    }

    const payload = {
        user_id: req.user.id,
        conversation_id: req.params.id,
        title
    };

    let data;
    try {
        data = await forwardToAiService('/assistant/conversation/rename', 'PATCH', payload);
    } catch (err) {
        console.warn('⚠️ AI service unavailable for renameConversation. Acknowledging locally.', err.message);
        data = { renamed: true, conversation_id: req.params.id, title, offline: true };
    }

    res.status(200).json({
        success: true,
        data
    });
});

exports.getAIGreeting = asyncHandler(async (req, res, next) => {
    const name = req.user.name || 'Team Member';
    const role = req.user.role || 'Employee';
    const timePhase = req.query.timePhase || 'morning';

    let greetingText = '';
    try {
        const prompt = `Generate a warm, encouraging, actionable 1-sentence workspace focus and productivity recommendation for ${name} who has the role "${role}". Do NOT include any greeting or salutation (such as "Good morning", "Good afternoon", "Good evening", "Hello", "Hi", etc.) and do NOT mention the user's name. Focus on organization-wide excellence, completing priority tasks, and keeping team activities up-to-date. Keep it under 25 words. Do not use markdown or quotes in the response.`;
        const systemInstruction = "You are a professional corporate workspace coach. Respond with exactly one sentence containing actionable productivity guidance. Never include greetings, welcomes, names, or salutations of any kind.";
        
        greetingText = await geminiService.generateChatCompletion(prompt, systemInstruction);
    } catch (err) {
        console.warn('⚠️ Greeting AI generation failed. Using fallback greeting.', err.message);
        greetingText = `Focus on completing your highest-priority tasks today, reviewing pending approvals, and ensuring all critical activities are up to date.`;
    }

    res.status(200).json({
        success: true,
        data: {
            greeting: greetingText
        }
    });
});
