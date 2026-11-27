const crypto = require('crypto');
const Interview = require('../../models/Interview');
const InterviewRound = require('../../models/InterviewRound');
const InterviewEvaluation = require('../../models/InterviewEvaluation');
const InterviewViolation = require('../../models/InterviewViolation');
const HiringDecision = require('../../models/HiringDecision');
const JobOpening = require('../../models/JobOpening');
const Applicant = require('../../models/Applicant');
const AuditLog = require('../../models/AuditLog');
const AppError = require('../../utils/AppError');

/**
 * Helper function to recalculate the parent interview's average evaluation score.
 */
const updateInterviewOverallScore = async (interviewId) => {
    try {
        const interview = await Interview.findById(interviewId);
        if (!interview) return;

        const rounds = await InterviewRound.find({ interviewId: interview._id });
        const roundIds = rounds.map(r => r._id);
        const evaluations = await InterviewEvaluation.find({ roundId: { $in: roundIds } });

        if (evaluations.length > 0) {
            const scores = evaluations.map(e => e.score).filter(s => typeof s === 'number');
            if (scores.length > 0) {
                const avgScore = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
                
                let recommendation = 'None';
                const hasFail = scores.some(s => s < 50);
                if (hasFail || avgScore < 50) {
                    recommendation = 'Reject';
                } else if (avgScore >= 75) {
                    recommendation = 'Select';
                } else if (avgScore >= 60) {
                    recommendation = 'Hold';
                } else {
                    recommendation = 'Reject';
                }

                interview.overallScore = avgScore;
                interview.recommendation = recommendation;
                await interview.save();
            }
        }
    } catch (err) {
        console.error('Error recalculating overall score:', err);
    }
};
exports.updateInterviewOverallScore = updateInterviewOverallScore;

/**
 * Create a new interview record securely scoped to user organization.
 */
exports.createInterview = async (userContext, payload, clientInfo) => {
    const { jobId, applicantId, status, overallScore, recommendation, notes } = payload;

    // Multi-tenant validation: verify job opening belongs to user organization
    const job = await JobOpening.findOne({ _id: jobId, organizationId: userContext.organizationId });
    if (!job) {
        throw new AppError('Job opening not found or access denied', 404);
    }

    // Multi-tenant validation: verify applicant belongs to user organization
    const applicant = await Applicant.findOne({ _id: applicantId, organizationId: userContext.organizationId });
    if (!applicant) {
        throw new AppError('Applicant not found or access denied', 404);
    }

    // Create the interview record
    const interview = await Interview.create({
        organizationId: userContext.organizationId,
        jobId,
        applicantId,
        status: status || 'Scheduled',
        overallScore: overallScore || 0,
        recommendation: recommendation || 'None',
        notes: notes || ''
    });

    // Create Audit Log entry
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'INTERVIEW_CREATE',
        details: `Created interview [${interview._id}] for applicant [${applicant.candidateName}] on job [${job.title}]`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    return interview;
};

/**
 * Retrieve interviews scoped to user organization with pagination and filters.
 */
exports.getInterviews = async (userContext, query) => {
    const queryObj = { organizationId: userContext.organizationId };

    if (query.applicantId) queryObj.applicantId = query.applicantId;
    if (query.jobId) queryObj.jobId = query.jobId;
    if (query.status) queryObj.status = query.status;
    if (query.recommendation) queryObj.recommendation = query.recommendation;

    // Search query filtering by candidate name or job title
    if (query.search) {
        const matchedApplicants = await Applicant.find({
            organizationId: userContext.organizationId,
            candidateName: { $regex: query.search, $options: 'i' }
        }).select('_id');
        const applicantIds = matchedApplicants.map(a => a._id);
        
        const matchedJobs = await JobOpening.find({
            organizationId: userContext.organizationId,
            title: { $regex: query.search, $options: 'i' }
        }).select('_id');
        const jobIds = matchedJobs.map(j => j._id);

        queryObj.$or = [
            { applicantId: { $in: applicantIds } },
            { jobId: { $in: jobIds } }
        ];
    }

    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 10;
    const skip = (page - 1) * limit;

    const totalEntries = await Interview.countDocuments(queryObj);

    const interviewIds = await Interview.find(queryObj)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .select('_id');

    for (const item of interviewIds) {
        await updateInterviewOverallScore(item._id);
    }

    const interviews = await Interview.find(queryObj)
        .populate('jobId', 'title department location status')
        .populate('applicantId', 'candidateName email phone status')
        .populate({
            path: 'rounds',
            populate: [
                { path: 'evaluations' },
                { path: 'violations' },
                { path: 'interviewerIds', select: 'name email' }
            ]
        })
        .populate('hiringDecision')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean();

    return {
        records: interviews,
        pagination: {
            currentPage: page,
            totalPages: Math.ceil(totalEntries / limit),
            totalEntries,
            entriesPerPage: limit
        }
    };
};

/**
 * Retrieve a single interview details with populates, scoped to organization.
 */
exports.getInterviewById = async (userContext, interviewId) => {
    await updateInterviewOverallScore(interviewId);

    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId })
        .populate('jobId', 'title department location status')
        .populate('applicantId', 'candidateName email phone status')
        .populate({
            path: 'rounds',
            populate: [
                { path: 'evaluations' },
                { path: 'violations' },
                { path: 'interviewerIds', select: 'name email' }
            ]
        })
        .populate('hiringDecision');

    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    let hasGeneratedToken = false;
    if (interview.rounds) {
        for (const round of interview.rounds) {
            if (!round.candidateToken) {
                round.candidateToken = crypto.randomBytes(32).toString('hex');
                round.candidateTokenExpires = new Date(new Date(round.scheduledTime).getTime() + 24 * 60 * 60 * 1000);
                await round.save();
                hasGeneratedToken = true;
            }
        }
    }

    if (hasGeneratedToken) {
        return await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId })
            .populate('jobId', 'title department location status')
            .populate('applicantId', 'candidateName email phone status')
            .populate({
                path: 'rounds',
                populate: [
                    { path: 'evaluations' },
                    { path: 'violations' },
                    { path: 'interviewerIds', select: 'name email' }
                ]
            })
            .populate('hiringDecision');
    }

    return interview;
};

/**
 * Update an existing interview, scoped to organization, and write audit log.
 */
exports.updateInterview = async (userContext, interviewId, payload, clientInfo) => {
    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId });
    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    const updatableFields = ['status', 'overallScore', 'recommendation', 'notes'];
    updatableFields.forEach(field => {
        if (payload[field] !== undefined) {
            interview[field] = payload[field];
        }
    });

    await interview.save();

    // Create Audit Log entry
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'INTERVIEW_UPDATE',
        details: `Updated interview [${interview._id}]: status=${interview.status}, recommendation=${interview.recommendation}, overallScore=${interview.overallScore}`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    // Fetch populated updated record
    return await Interview.findById(interview._id)
        .populate('jobId', 'title department location status')
        .populate('applicantId', 'candidateName email phone status')
        .populate({
            path: 'rounds',
            populate: [
                { path: 'evaluations' },
                { path: 'violations' },
                { path: 'interviewerIds', select: 'name email' }
            ]
        })
        .populate('hiringDecision');
};

/**
 * Safely delete interview and cascade delete all associated rounds, evaluations, violations, and decisions.
 */
exports.deleteInterview = async (userContext, interviewId, clientInfo) => {
    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId });
    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    // 1. Fetch rounds to cascade delete evaluations and violations
    const rounds = await InterviewRound.find({ interviewId: interview._id });
    const roundIds = rounds.map(r => r._id);

    // 2. Cascading deletes
    await InterviewEvaluation.deleteMany({ roundId: { $in: roundIds } });
    await InterviewViolation.deleteMany({ roundId: { $in: roundIds } });
    await InterviewRound.deleteMany({ interviewId: interview._id });
    await HiringDecision.deleteMany({ interviewId: interview._id });

    // 3. Delete the interview record itself
    await interview.deleteOne();

    // Create Audit Log entry
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'INTERVIEW_DELETE',
        details: `Deleted interview [${interviewId}] and all associated rounds, evaluations, violations, and hiring decisions.`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    return true;
};

/**
 * Create a new interview round, scoped to the parent interview's organization.
 */
exports.createInterviewRound = async (interviewId, userContext, payload, clientInfo) => {
    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId })
        .populate('applicantId', 'candidateName email')
        .populate('jobId', 'title');
    
    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    // Resolve interviewer ids
    let interviewerIds = [];
    if (payload.interviewerName) {
        const User = require('../../models/User');
        const matchedUser = await User.findOne({
            organizationId: userContext.organizationId,
            name: { $regex: new RegExp(`^${payload.interviewerName.trim()}$`, 'i') }
        });
        if (matchedUser) {
            interviewerIds.push(matchedUser._id);
        } else {
            const fallbackUser = await User.findOne({
                organizationId: userContext.organizationId,
                $or: [
                    { name: { $regex: payload.interviewerName, $options: 'i' } },
                    { email: { $regex: payload.interviewerName, $options: 'i' } }
                ]
            });
            if (fallbackUser) {
                interviewerIds.push(fallbackUser._id);
            } else {
                interviewerIds.push(userContext.id);
            }
        }
    } else {
        interviewerIds.push(userContext.id);
    }

    // Auto-calculate round number
    const existingRoundsCount = await InterviewRound.countDocuments({ interviewId: interview._id });
    const roundNumber = existingRoundsCount + 1;

    const candidateToken = crypto.randomBytes(32).toString('hex');
    const candidateTokenExpires = new Date(new Date(payload.scheduledTime).getTime() + 24 * 60 * 60 * 1000);

    const newRound = await InterviewRound.create({
        interviewId: interview._id,
        roundNumber,
        roundType: payload.roundType,
        status: 'Scheduled',
        interviewerIds,
        interviewerName: payload.interviewerName || userContext.name,
        scheduledTime: new Date(payload.scheduledTime),
        durationMinutes: payload.durationMinutes,
        meetingUrl: payload.meetingUrl || '',
        proctoringEnabled: false,
        notes: payload.notes || '',
        candidateToken,
        candidateTokenExpires
    });

    // Update parent interview status back to Scheduled for the next round
    interview.status = 'Scheduled';
    await interview.save();

    // Create Audit Log
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'INTERVIEW_ROUND_CREATE',
        details: `Scheduled interview round [${roundNumber}] of type [${payload.roundType}] for candidate [${interview.applicantId?.candidateName || 'Unknown'}]`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    // Send interview confirmation email to candidate if requested (defaults to true)
    if (payload.sendEmail !== false && interview.applicantId && interview.applicantId.email) {
        try {
            const emailService = require('../../services/emailService');
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            emailService.sendInterviewScheduledEmail({
                toEmail: interview.applicantId.email,
                candidateName: interview.applicantId.candidateName || 'Candidate',
                jobTitle: interview.jobId?.title || 'Job Position',
                roundType: newRound.roundType,
                scheduledTime: newRound.scheduledTime,
                durationMinutes: newRound.durationMinutes,
                portalUrl: `${frontendUrl}/interview/${newRound.candidateToken}`,
                isReschedule: false
            }).catch(err => {
                console.error('Failed to send interview scheduled email to candidate:', err);
            });
        } catch (emailErr) {
            console.error('Email trigger error inside createInterviewRound:', emailErr);
        }
    }

    return newRound;
};

/**
/**
 * Retrieve public interview round details by candidate token.
 */
exports.getPublicRoundDetails = async (token) => {
    if (!token) {
        throw new AppError('Candidate token is required', 400);
    }

    const round = await InterviewRound.findOne({ candidateToken: token })
        .populate({
            path: 'interviewId',
            populate: [
                { path: 'applicantId', select: 'candidateName email' },
                { path: 'jobId', select: 'title department location' }
            ]
        })
        .populate('interviewerIds', 'name');

    if (!round) {
        throw new AppError('Interview round not found or invalid token', 404);
    }

    // Deny access if the round is completed or evaluation-completed
    if (round.status === 'Completed' || round.status === 'Evaluation-Completed') {
        throw new AppError('This interview has already been completed and the link is no longer active.', 403);
    }

    const interview = round.interviewId;
    if (!interview) {
        throw new AppError('Associated interview session not found', 404);
    }

    const applicant = interview.applicantId;
    const job = interview.jobId;

    // Dynamically assign Jitsi Meet URL if empty
    if (!round.meetingUrl) {
        round.meetingUrl = `https://meet.jit.si/hrms-interview-${round.roundType.toLowerCase()}-${round._id}`;
        await round.save();
    }

    return {
        id: round._id.toString(),
        roundNumber: round.roundNumber,
        roundType: round.roundType,
        status: round.status,
        scheduledTime: round.scheduledTime,
        durationMinutes: round.durationMinutes,
        notes: round.notes || '',
        candidateName: applicant ? applicant.candidateName : 'Candidate',
        candidateEmail: applicant ? applicant.email : '',
        jobTitle: job ? job.title : 'Job Role',
        jobDepartment: job ? job.department : '',
        jobLocation: job ? job.location : '',
        interviewers: round.interviewerIds ? round.interviewerIds.map(i => i.name) : []
    };
};

/**
 * Log candidate system check and return round details containing meeting/session URL.
 */
exports.submitSystemCheck = async (token, checkDetails) => {
    if (!token) {
        throw new AppError('Candidate token is required', 400);
    }

    const round = await InterviewRound.findOne({ candidateToken: token });
    if (!round) {
        throw new AppError('Interview round not found or invalid token', 404);
    }

    // Deny access if the round is completed or evaluation-completed
    if (round.status === 'Completed' || round.status === 'Evaluation-Completed') {
        throw new AppError('This interview has already been completed and the link is no longer active.', 403);
    }

    // If no meeting URL was configured by the interviewer, dynamically generate a secure Jitsi Meet room
    if (!round.meetingUrl) {
        round.meetingUrl = `https://meet.jit.si/hrms-interview-${round.roundType.toLowerCase()}-${round._id}`;
        await round.save();
    }

    return round;
};

/**
 * Update/reschedule an existing interview round, scoped to parent interview's organization.
 */
exports.updateInterviewRound = async (interviewId, roundId, userContext, payload, clientInfo) => {
    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId })
        .populate('applicantId', 'candidateName email')
        .populate('jobId', 'title');
    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    const round = await InterviewRound.findOne({ _id: roundId, interviewId: interview._id });
    if (!round) {
        throw new AppError('Interview round not found', 404);
    }

    // Resolve interviewer ids if interviewerName is provided
    if (payload.interviewerName !== undefined) {
        let interviewerIds = [];
        if (payload.interviewerName.trim()) {
            const User = require('../../models/User');
            const matchedUser = await User.findOne({
                organizationId: userContext.organizationId,
                name: { $regex: new RegExp(`^${payload.interviewerName.trim()}$`, 'i') }
            });
            if (matchedUser) {
                interviewerIds.push(matchedUser._id);
            } else {
                const fallbackUser = await User.findOne({
                    organizationId: userContext.organizationId,
                    $or: [
                        { name: { $regex: payload.interviewerName, $options: 'i' } },
                        { email: { $regex: payload.interviewerName, $options: 'i' } }
                    ]
                });
                if (fallbackUser) {
                    interviewerIds.push(fallbackUser._id);
                } else {
                    interviewerIds.push(userContext.id);
                }
            }
        } else {
            interviewerIds.push(userContext.id);
        }
        round.interviewerIds = interviewerIds;
        round.interviewerName = payload.interviewerName;
    }

    // Update other allowed fields
    const updatableFields = ['roundType', 'scheduledTime', 'durationMinutes', 'meetingUrl', 'status', 'notes', 'proctoringEnabled'];
    updatableFields.forEach(field => {
        if (payload[field] !== undefined) {
            if (field === 'scheduledTime') {
                round[field] = new Date(payload[field]);
            } else {
                round[field] = payload[field];
            }
        }
    });

    await round.save();

    // Create Audit Log
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'INTERVIEW_ROUND_UPDATE',
        details: `Updated interview round [${round.roundNumber}] of type [${round.roundType}] for candidate [${interview.applicantId?.candidateName || 'Unknown'}]`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    // Send interview reschedule/update email to candidate if requested (defaults to true)
    if (payload.sendEmail !== false && interview.applicantId && interview.applicantId.email) {
        try {
            const emailService = require('../../services/emailService');
            const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
            emailService.sendInterviewScheduledEmail({
                toEmail: interview.applicantId.email,
                candidateName: interview.applicantId.candidateName || 'Candidate',
                jobTitle: interview.jobId?.title || 'Job Position',
                roundType: round.roundType,
                scheduledTime: round.scheduledTime,
                durationMinutes: round.durationMinutes,
                portalUrl: `${frontendUrl}/interview/${round.candidateToken}`,
                isReschedule: true
            }).catch(err => {
                console.error('Failed to send interview rescheduled email to candidate:', err);
            });
        } catch (emailErr) {
            console.error('Email trigger error inside updateInterviewRound:', emailErr);
        }
    }

    // Return round populated with interviewer details
    return await InterviewRound.findById(round._id).populate('interviewerIds', 'name email');
};

/**
 * Retrieve public interview round details by candidate token.
 * This is public, no authentication is required, so sensitive info like meetingUrl is excluded.
 */
exports.getPublicRoundByToken = async (token) => {
    if (!token) {
        throw new AppError('Candidate token is required', 400);
    }

    const round = await InterviewRound.findOne({ candidateToken: token })
        .populate({
            path: 'interviewId',
            populate: [
                { path: 'jobId', select: 'title department location' },
                { path: 'applicantId', select: 'candidateName email phone' }
            ]
        })
        .populate('interviewerIds', 'name email');

    if (!round) {
        throw new AppError('Interview link is invalid', 404);
    }

    // Validate expiration
    if (round.candidateTokenExpires && new Date() > round.candidateTokenExpires) {
        throw new AppError('This interview link has expired', 400);
    }

    // Validate round status
    if (round.status === 'Scheduled') {
        throw new AppError('The interview session has not started yet. Please wait for the recruiter to start the session.', 400);
    }
    if (['Completed', 'Cancelled', 'Failed'].includes(round.status)) {
        throw new AppError(`This interview round is already ${round.status.toLowerCase()}`, 400);
    }

    // Validate parent interview status
    if (!round.interviewId || round.interviewId.status === 'Cancelled') {
        throw new AppError('This interview session has been cancelled', 400);
    }

    // Return sanitized candidate and round info (meetingUrl EXCLUDED for security)
    return {
        id: round._id,
        roundNumber: round.roundNumber,
        roundType: round.roundType,
        status: round.status,
        scheduledTime: round.scheduledTime,
        durationMinutes: round.durationMinutes,
        notes: round.notes,
        candidateName: round.interviewId?.applicantId?.candidateName,
        candidateEmail: round.interviewId?.applicantId?.email,
        jobTitle: round.interviewId?.jobId?.title,
        jobDepartment: round.interviewId?.jobId?.department,
        jobLocation: round.interviewId?.jobId?.location,
        interviewers: round.interviewerIds?.map(i => i.name)
    };
};

/**
 * Record public candidate system checks and return the meeting URL.
 */
exports.submitPublicSystemCheck = async (token, payload, clientInfo) => {
    if (!token) {
        throw new AppError('Candidate token is required', 400);
    }

    const round = await InterviewRound.findOne({ candidateToken: token })
        .populate({
            path: 'interviewId',
            populate: [
                { path: 'applicantId', select: 'candidateName' }
            ]
        });

    if (!round) {
        throw new AppError('Interview link is invalid', 404);
    }

    // Validate expiration
    if (round.candidateTokenExpires && new Date() > round.candidateTokenExpires) {
        throw new AppError('This interview link has expired', 400);
    }

    // Validate round status
    if (round.status === 'Scheduled') {
        throw new AppError('The interview session has not started yet. Please wait for the recruiter to start the session.', 400);
    }
    if (['Completed', 'Cancelled', 'Failed'].includes(round.status)) {
        throw new AppError(`This interview round is already ${round.status.toLowerCase()}`, 400);
    }

    // Validate parent interview status
    if (!round.interviewId || round.interviewId.status === 'Cancelled') {
        throw new AppError('This interview session has been cancelled', 400);
    }

    // Validate diagnostics results
    const { cameraPassed, microphonePassed, browserCompatible, internetConnected } = payload;
    if (cameraPassed !== true || microphonePassed !== true || browserCompatible !== true || internetConnected !== true) {
        throw new AppError('Candidate must pass all system checks (camera, mic, browser compatibility, internet connection) to continue', 400);
    }

    // Save checks
    round.systemCheck = {
        cameraPassed: true,
        microphonePassed: true,
        browserCompatible: true,
        internetConnected: true,
        checkedAt: new Date(),
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    };

    // Transition round and interview status to In-Progress if they are Scheduled
    if (round.status === 'Scheduled') {
        round.status = 'In-Progress';
    }

    const parentInterview = await Interview.findById(round.interviewId);
    if (parentInterview && parentInterview.status === 'Scheduled') {
        parentInterview.status = 'In-Progress';
        await parentInterview.save();
    }

    await round.save();

    // Create Audit Log entry for candidate action
    await AuditLog.create({
        organizationId: round.interviewId.organizationId,
        performedBy: null, // Public candidate execution
        action: 'INTERVIEW_ROUND_SYSTEM_CHECK_PASS',
        details: `Candidate [${round.interviewId?.applicantId?.candidateName || 'Unknown'}] passed diagnostics for round [${round.roundNumber}] (${round.roundType})`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    // If no meeting URL was configured by the interviewer, dynamically generate a secure Jitsi Meet room
    if (!round.meetingUrl) {
        round.meetingUrl = `https://meet.jit.si/hrms-interview-${round.roundType.toLowerCase()}-${round._id}`;
        await round.save();
    }

    // Securely return meeting URL now that checks are passed and logged
    return {
        success: true,
        message: 'System checks passed successfully',
        meetingUrl: round.meetingUrl
    };
};

/**
 * Create or update a hiring decision for an interview.
 */
exports.saveHiringDecision = async (userContext, interviewId, payload, clientInfo) => {
    const interview = await Interview.findOne({ _id: interviewId, organizationId: userContext.organizationId });
    if (!interview) {
        throw new AppError('Interview record not found', 404);
    }

    const { status, offeredSalary, joiningDate, offerLetterUrl } = payload;

    let decision = await HiringDecision.findOne({ interviewId });
    if (decision) {
        decision.status = status;
        if (offeredSalary !== undefined) decision.offeredSalary = offeredSalary;
        if (joiningDate !== undefined) decision.joiningDate = joiningDate;
        if (offerLetterUrl !== undefined) decision.offerLetterUrl = offerLetterUrl;
        if (!decision.reviewedByIds.includes(userContext.id)) {
            decision.reviewedByIds.push(userContext.id);
        }
        await decision.save();
    } else {
        decision = await HiringDecision.create({
            interviewId: interview._id,
            applicantId: interview.applicantId,
            status,
            offeredSalary,
            joiningDate,
            offerLetterUrl,
            reviewedByIds: [userContext.id],
            decisionDate: new Date()
        });
    }

    // Update parent interview status to Completed
    interview.status = 'Completed';
    await interview.save();

    // Create Audit Log entry
    await AuditLog.create({
        organizationId: userContext.organizationId,
        performedBy: userContext.id,
        action: 'HIRING_DECISION_SAVE',
        details: `Saved hiring decision for interview [${interviewId}]: status=${status}`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    return decision;
};
