const aiInterviewService = require('./aiInterview.service');
const asyncHandler = require('../../utils/asyncHandler');

/**
 * Extracts client metadata (IP Address, User Agent) from request.
 */
const getClientInfo = (req) => {
    return {
        ipAddress: req.ip || req.connection?.remoteAddress || '127.0.0.1',
        userAgent: req.headers['user-agent'] || 'Unknown'
    };
};

/**
 * HTTP POST handler to start a new AI Interview session.
 */
exports.startSession = asyncHandler(async (req, res, next) => {
    const userContext = req.user; // might be undefined for public endpoints
    const clientInfo = getClientInfo(req);
    const { interviewRoundId } = req.body;

    const session = await aiInterviewService.startSession(interviewRoundId, userContext, clientInfo);

    res.status(201).json({
        success: true,
        data: session
    });
});

/**
 * HTTP GET handler to retrieve session information by ID.
 */
exports.getSessionById = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const session = await aiInterviewService.getSessionById(req.params.id, userContext);

    res.status(200).json({
        success: true,
        data: session
    });
});

/**
 * HTTP POST handler to request the next question.
 */
exports.generateNextQuestion = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);

    const question = await aiInterviewService.generateNextQuestion(req.params.id, userContext, clientInfo);

    res.status(200).json({
        success: true,
        data: question
    });
});

/**
 * HTTP POST handler to record candidate answer to a question.
 */
exports.submitAnswer = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);
    const { questionId, answer } = req.body;

    const result = await aiInterviewService.submitAnswer(
        req.params.id,
        questionId,
        answer,
        userContext,
        clientInfo
    );

    res.status(200).json({
        success: true,
        message: result.message
    });
});

/**
 * HTTP POST handler to complete an AI Interview Session.
 */
exports.completeSession = asyncHandler(async (req, res, next) => {
    const userContext = req.user;
    const clientInfo = getClientInfo(req);

    const result = await aiInterviewService.completeSession(req.params.id, userContext, clientInfo);

    res.status(200).json({
        success: true,
        message: result.message
    });
});
