const interviewService = require('./interview.service');
const asyncHandler = require('../../utils/asyncHandler');

/**
 * Extracts client metadata (IP Address, User Agent) from the express request object.
 */
const getClientInfo = (req) => {
    return {
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'] || 'Unknown'
    };
};

/**
 * HTTP POST handler to create an interview.
 */
exports.createInterview = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    const newInterview = await interviewService.createInterview(userContext, req.body, clientInfo);
    
    res.status(201).json({
        success: true,
        data: newInterview
    });
});

/**
 * HTTP GET handler to retrieve list of interviews.
 */
exports.getInterviews = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    
    const result = await interviewService.getInterviews(userContext, req.query);
    
    res.status(200).json({
        success: true,
        data: result.records,
        pagination: result.pagination
    });
});

/**
 * HTTP GET handler to retrieve single interview details.
 */
exports.getInterviewById = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    
    const interview = await interviewService.getInterviewById(userContext, req.params.id);
    
    res.status(200).json({
        success: true,
        data: interview
    });
});

/**
 * HTTP PATCH handler to update interview properties.
 */
exports.updateInterview = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    const updatedInterview = await interviewService.updateInterview(userContext, req.params.id, req.body, clientInfo);
    
    res.status(200).json({
        success: true,
        data: updatedInterview
    });
});

/**
 * HTTP DELETE handler to delete an interview record and cascade sub-records.
 */
exports.deleteInterview = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    await interviewService.deleteInterview(userContext, req.params.id, clientInfo);
    
    res.status(200).json({
        success: true,
        message: 'Interview record and associated resources successfully deleted.'
    });
});

/**
 * HTTP POST handler to create an interview round.
 */
exports.createRound = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    const newRound = await interviewService.createInterviewRound(req.params.id, userContext, req.body, clientInfo);
    
    res.status(201).json({
        success: true,
        data: newRound
    });
});

/**
 * HTTP PATCH handler to update/reschedule an interview round.
 */
exports.updateRound = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    const updatedRound = await interviewService.updateInterviewRound(
        req.params.id,
        req.params.roundId,
        userContext,
        req.body,
        clientInfo
    );
    
    res.status(200).json({
        success: true,
        data: updatedRound
    });
});

/**
 * HTTP GET handler to fetch public round details for candidate portal lobby (Jitsi).
 */
exports.getPublicRoundDetails = asyncHandler(async (req, res, next) => {
    const roundDetails = await interviewService.getPublicRoundDetails(req.params.token);
    
    res.status(200).json({
        success: true,
        data: roundDetails
    });
});

/**
 * HTTP GET handler to fetch public interview round details.
 */
exports.getPublicRoundByToken = asyncHandler(async (req, res, next) => {
    const roundData = await interviewService.getPublicRoundByToken(req.params.token);
    
    res.status(200).json({
        success: true,
        data: roundData
    });
});

/**
 * HTTP POST handler to confirm candidate system diagnostics and return meeting details.
 */
exports.submitSystemCheck = asyncHandler(async (req, res, next) => {
    const round = await interviewService.submitSystemCheck(req.params.token, req.body);
    
    res.status(200).json({
        success: true,
        data: round
    });
});

/**
 * HTTP POST handler to submit public system check and return meetingUrl.
 */
exports.submitPublicSystemCheck = asyncHandler(async (req, res, next) => {
    const clientInfo = getClientInfo(req);
    const result = await interviewService.submitPublicSystemCheck(req.params.token, req.body, clientInfo);
    
    res.status(200).json({
        success: true,
        data: result
    });
});

/**
 * HTTP POST handler to save/update hiring decision for an interview.
 */
exports.saveHiringDecision = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    
    const decision = await interviewService.saveHiringDecision(
        userContext,
        req.params.id,
        req.body,
        clientInfo
    );
    
    res.status(200).json({
        success: true,
        data: decision
    });
});
