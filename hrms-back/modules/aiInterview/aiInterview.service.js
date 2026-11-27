const AiInterviewSession = require('../../models/AiInterviewSession');
const AiInterviewQuestion = require('../../models/AiInterviewQuestion');
const Interview = require('../../models/Interview');
const InterviewRound = require('../../models/InterviewRound');
const JobOpening = require('../../models/JobOpening');
const Applicant = require('../../models/Applicant');
const AuditLog = require('../../models/AuditLog');
const AppError = require('../../utils/AppError');
const { generateChatCompletion } = require('../../services/geminiService');

// Pre-configured structured templates for interview sequence
const PLACEHOLDER_QUESTIONS = [
    {
        question: "Thank you for joining this interview today. Let's start with a brief introduction. Please describe your professional background and key experiences relevant to this role.",
        type: "General"
    },
    {
        question: "Tell me about a challenging technical or behavioral problem you solved in your previous project. What was your approach, and what did you learn from it?",
        type: "Technical"
    },
    {
        question: "How do you manage working under tight deadlines, or deal with conflicting priorities in a fast-paced team environment?",
        type: "Behavioral"
    },
    {
        question: "Can you describe a situation where you had a technical disagreement with a team member or stakeholder, and how did you go about resolving it?",
        type: "Behavioral"
    },
    {
        question: "Finally, what are your primary career objectives for the next few years, and what makes you interested in joining our organization?",
        type: "General"
    }
];

/**
 * Initialize a new AI Interview session linked to a scheduled InterviewRound.
 */
exports.startSession = async (interviewRoundId, userContext, clientInfo) => {
    const round = await InterviewRound.findById(interviewRoundId);
    if (!round) {
        throw new AppError('Interview round not found', 404);
    }

    const interview = await Interview.findById(round.interviewId);
    if (!interview) {
        throw new AppError('Parent interview record not found', 404);
    }

    // Tenant organization enforcement
    const organizationId = interview.organizationId;
    if (userContext && String(userContext.organizationId) !== String(organizationId)) {
        throw new AppError('Access denied: organization context mismatch', 403);
    }

    // Avoid duplicate sessions: if there's already a session that is ready or active, return it
    const existingSession = await AiInterviewSession.findOne({
        interviewRoundId: round._id,
        status: { $in: ['Ready', 'Active'] }
    });
    if (existingSession) {
        return existingSession;
    }

    // Create session record in MongoDB
    const session = await AiInterviewSession.create({
        organizationId,
        interviewId: interview._id,
        interviewRoundId: round._id,
        applicantId: interview.applicantId,
        status: 'Ready',
        metadata: {}
    });

    // Update parent entities' status to In-Progress if they are currently Scheduled
    if (round.status === 'Scheduled') {
        round.status = 'In-Progress';
        await round.save();
    }
    if (interview.status === 'Scheduled') {
        interview.status = 'In-Progress';
        await interview.save();
    }

    // Write audit log
    await AuditLog.create({
        organizationId,
        performedBy: userContext ? userContext.id : null,
        action: 'AI_INTERVIEW_SESSION_START',
        details: `Started AI Interview Session [${session._id}] for applicant [${interview.applicantId}]`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    return session;
};

/**
 * Retrieve session details by ID with populated info, verifying tenant organization scope.
 */
exports.getSessionById = async (sessionId, userContext) => {
    const session = await AiInterviewSession.findById(sessionId)
        .populate('interviewRoundId')
        .populate('applicantId', 'candidateName email phone');
    
    if (!session) {
        throw new AppError('AI Interview session not found', 404);
    }

    if (userContext && String(userContext.organizationId) !== String(session.organizationId)) {
        throw new AppError('Access denied: organization context mismatch', 403);
    }

    return session;
};

/**
 * Generate the next question in the session using Google Gemini AI, falling back to templates.
 */
exports.generateNextQuestion = async (sessionId, userContext, clientInfo) => {
    const session = await AiInterviewSession.findById(sessionId);
    if (!session) {
        throw new AppError('AI Interview session not found', 404);
    }

    if (userContext && String(userContext.organizationId) !== String(session.organizationId)) {
        throw new AppError('Access denied: organization context mismatch', 403);
    }

    if (['Completed', 'Evaluated', 'Failed'].includes(session.status)) {
        throw new AppError(`Cannot generate question for a session that is already ${session.status.toLowerCase()}`, 400);
    }

    // Transition session status to Active and set startedAt on the first question request
    if (session.status === 'Ready') {
        session.status = 'Active';
        session.startedAt = new Date();
        await session.save();
    }

    // Calculate sequence number
    const questionCount = await AiInterviewQuestion.countDocuments({ sessionId: session._id });
    const nextSequence = questionCount + 1;

    // Concurrency check: If a duplicate/concurrent request has already created the question, return it
    const existingQuestion = await AiInterviewQuestion.findOne({
        sessionId: session._id,
        sequence: nextSequence
    });
    if (existingQuestion) {
        return existingQuestion;
    }

    // Retrieve conversation history
    const history = await AiInterviewQuestion.find({ sessionId: session._id }).sort({ sequence: 1 });
    const transcript = history
        .map(q => `Q${q.sequence}: ${q.question}\nA${q.sequence}: ${q.candidateAnswer || '(No answer recorded)'}`)
        .join('\n\n');

    // Populate metadata relationships
    const populatedSession = await AiInterviewSession.findById(session._id)
        .populate({
            path: 'interviewId',
            populate: { path: 'jobId' }
        })
        .populate('applicantId')
        .populate('interviewRoundId');

    const applicant = populatedSession.applicantId;
    const job = populatedSession.interviewId?.jobId;
    const round = populatedSession.interviewRoundId;

    // Resolve resume or fallback details
    const yearsOfExp = applicant?.yearsOfExperience || 0;
    const qualification = applicant?.highestQualification || 'Not specified';
    const currentCompany = applicant?.currentCompany || 'N/A';
    const skillsContext = `Candidate: ${applicant?.candidateName || 'Applicant'}. Experience: ${yearsOfExp} years. Highest Qualification: ${qualification}. Current/Previous Company: ${currentCompany}.`;
    
    // Check if session has stored resumeText in metadata, else use candidate profiles summary
    const resumeText = session.metadata?.resumeText || skillsContext;

    // Difficulty and interview parameters
    const difficulty = session.metadata?.difficulty || 'Medium';
    const roundType = round?.roundType || 'General';

    // Formulate prompt instructions
    const systemInstruction = `You are a professional AI interviewer conducting a ${roundType} interview for the job position "${job?.title || 'Role'}".
Difficulty level is set to: ${difficulty}.
You must choose from the following categories depending on the conversation progress: 'Technical', 'HR', 'Behavioral', 'Scenario Based'.
Generate the next question to ask the candidate.

For the first question (sequence = 1), welcome the candidate briefly by name (${applicant?.candidateName || 'there'}) and ask an introductory question.
For subsequent questions, analyze the conversation history. You may choose to ask a follow-up question to probe deeper into the candidate's last answer, or transition to a new topic or category.

You MUST respond with a strict JSON object containing:
{
    "question": "The question text to ask the candidate",
    "category": "Technical" | "HR" | "Behavioral" | "Scenario Based",
    "rationale": "Brief internal explanation of what this question aims to evaluate"
}
Output valid JSON only. Do not wrap in markdown \`\`\`json blocks or write any markdown text outside the JSON.`;

    const userPrompt = `Candidate Name: ${applicant?.candidateName || 'Candidate'}
Job Title: ${job?.title || 'Position'}
Department: ${job?.department || 'Unassigned'}

Candidate Profile Details:
${resumeText}

Conversation History (So far):
${transcript || '(None - this is the beginning of the interview; greet and ask opening question)'}

Generate the next question.`;

    let questionText = '';
    let questionType = 'General';

    try {
        const rawAiResponse = await generateChatCompletion(userPrompt, systemInstruction);
        if (rawAiResponse && !rawAiResponse.includes('Could not find this information')) {
            // Sanitize markdown wrappers if any
            let cleanJsonText = rawAiResponse.trim();
            if (cleanJsonText.startsWith('```json')) {
                cleanJsonText = cleanJsonText.substring(7);
            }
            if (cleanJsonText.endsWith('```')) {
                cleanJsonText = cleanJsonText.substring(0, cleanJsonText.length - 3);
            }
            cleanJsonText = cleanJsonText.trim();

            const parsed = JSON.parse(cleanJsonText);
            if (parsed && parsed.question) {
                questionText = parsed.question.trim();
                questionType = parsed.category || 'General';
            }
        }
    } catch (err) {
        console.error('⚠️  Failed to generate dynamic AI question, running local template fallback:', err.message);
    }

    // Self-healing fallback if Gemini is rate limited or returns bad formats
    if (!questionText) {
        const templateIndex = questionCount % PLACEHOLDER_QUESTIONS.length;
        const template = PLACEHOLDER_QUESTIONS[templateIndex];
        questionText = template.question;
        questionType = template.type;
    }

    try {
        const newQuestion = await AiInterviewQuestion.create({
            sessionId: session._id,
            sequence: nextSequence,
            question: questionText,
            questionType,
            aiGenerated: true,
            candidateAnswer: ''
        });
        return newQuestion;
    } catch (err) {
        if (err.code === 11000) {
            const concurrentQuestion = await AiInterviewQuestion.findOne({
                sessionId: session._id,
                sequence: nextSequence
            });
            if (concurrentQuestion) {
                return concurrentQuestion;
            }
        }
        throw err;
    }
};

/**
 * Submit the candidate's answer for a specific question in the session.
 */
exports.submitAnswer = async (sessionId, questionId, answer, userContext, clientInfo) => {
    const session = await AiInterviewSession.findById(sessionId);
    if (!session) {
        throw new AppError('AI Interview session not found', 404);
    }

    if (userContext && String(userContext.organizationId) !== String(session.organizationId)) {
        throw new AppError('Access denied: organization context mismatch', 403);
    }

    if (session.status !== 'Active') {
        throw new AppError(`Cannot submit answer. Session is currently in status: ${session.status.toLowerCase()}`, 400);
    }

    const question = await AiInterviewQuestion.findOne({ _id: questionId, sessionId: session._id });
    if (!question) {
        throw new AppError('Question not found or does not belong to this session', 404);
    }

    // Update candidate answer details
    question.candidateAnswer = answer;
    question.answerTimestamp = new Date();
    await question.save();

    // Append to running session transcript text
    const transcriptLine = `Q${question.sequence}: ${question.question}\nA${question.sequence}: ${answer}\n\n`;
    session.transcript = (session.transcript || '') + transcriptLine;
    await session.save();

    return {
        success: true,
        message: 'Answer successfully recorded'
    };
};

/**
 * Terminate/complete the AI Interview Session, updating round status.
 */
exports.completeSession = async (sessionId, userContext, clientInfo) => {
    const session = await AiInterviewSession.findById(sessionId);
    if (!session) {
        throw new AppError('AI Interview session not found', 404);
    }

    if (userContext && String(userContext.organizationId) !== String(session.organizationId)) {
        throw new AppError('Access denied: organization context mismatch', 403);
    }

    if (session.status !== 'Active') {
        throw new AppError(`Cannot complete session. Status is currently: ${session.status.toLowerCase()}`, 400);
    }

    // Transition session status
    session.status = 'Completed';
    session.completedAt = new Date();
    await session.save();

    // Transition parent InterviewRound status to Completed
    const round = await InterviewRound.findById(session.interviewRoundId);
    if (round) {
        round.status = 'Completed';
        await round.save();
    }

    // Transition parent Interview and run AI grading evaluation
    const parentInterview = await Interview.findById(session.interviewId)
        .populate('jobId')
        .populate('applicantId');

    if (parentInterview) {
        const job = parentInterview.jobId;
        const applicant = parentInterview.applicantId;

        let score = 15; // default fallback score (user requested 10-15 instead of 0)
        let detailedFeedback = "The candidate completed the AI interview session, but the automated grading service was temporarily offline.";
        let strengths = [];
        let weaknesses = ["Automated grading service encountered an error."];
        let recommendation = "Reject";

        // Call Gemini to evaluate the transcript
        try {
            const systemInstruction = `You are a fair and precise AI recruitment evaluation expert. Evaluate the candidate's completed interview transcript for the position of "${job?.title || 'Candidate Role'}".

SCORING RUBRIC - Grade answers based on correctness, clarity, depth, accuracy, and job fit:
- Score 90-100: Outstanding. Exceptional depth, technical accuracy, and communication. Real-world examples with deep understanding demonstrated.
- Score 75-89: Strong. Correct answers with good depth, clear communication, and relevant examples. Demonstrates solid understanding of the role.
- Score 60-74: Good. Mostly correct answers but lacking some depth or specificity. Shows competence but not exceptional performance.
- Score 40-59: Below Average. Some correct points but significant gaps, vagueness, or technical errors.
- Score 20-39: Poor. Mostly incorrect, very vague, or generic answers with little substance.
- Score 0-19: Very Poor. "I don't know", blank, skipped, or completely irrelevant/nonsense answers.

IMPORTANT RULES:
1. If the candidate provides detailed, technically correct answers with real-world examples, they MUST score 75+.
2. If the candidate answers ALL questions correctly with depth and clarity, they should score 80-95.
3. If the candidate says "I don't know" or skips all questions, score MUST be 0-10.
4. Do NOT penalize for minor formatting or casual phrasing. Focus on substance and correctness.
5. Reward specific examples, technical accuracy, structured responses, and self-awareness.

You MUST respond with a strict, valid JSON object containing exactly the following keys:
{
    "score": 85, // Integer between 0 and 100
    "detailedFeedback": "Detailed, professional assessment summarizing overall performance, correctness of answers, and core competencies displayed.",
    "strengths": ["Strength 1", "Strength 2"], // Array of strings (2-4 items)
    "weaknesses": ["Weakness 1", "Weakness 2"], // Array of strings (2-4 items)
    "recommendation": "Select" | "Reject" | "Hold" | "None" // Choose exactly one of these string values
}
Do not write any markdown formatting, do not wrap your response in \`\`\`json blocks. Return raw JSON string only.`;

            const userPrompt = `Candidate Name: ${applicant?.candidateName || 'Applicant'}
Job Profile: ${job?.title || 'Role'}
Interview Transcript:
${session.transcript || '(No transcript recorded)'}

Evaluate the transcript and output the JSON scorecard.`;

            const rawAiResponse = await generateChatCompletion(userPrompt, systemInstruction);
            if (rawAiResponse) {
                // Robust extraction of JSON object matching curly braces
                const jsonMatch = rawAiResponse.match(/\{[\s\S]*\}/);
                if (jsonMatch) {
                    const parsed = JSON.parse(jsonMatch[0].trim());
                    if (parsed.score !== undefined) score = Number(parsed.score);
                    if (parsed.detailedFeedback) detailedFeedback = parsed.detailedFeedback;
                    if (parsed.strengths) strengths = parsed.strengths;
                    if (parsed.weaknesses) weaknesses = parsed.weaknesses;
                    if (parsed.recommendation) recommendation = parsed.recommendation;
                } else {
                    throw new Error("Could not extract JSON block from Gemini response.");
                }
            } else {
                throw new Error("Empty response received from Gemini.");
            }
        } catch (evalErr) {
            console.error("Failed to run Gemini automated evaluation, running fallback grading:", evalErr);
            
            // Calculate a smart local fallback grade based on responsiveness
            try {
                const AiInterviewQuestion = require('../../models/AiInterviewQuestion');
                const questions = await AiInterviewQuestion.find({ sessionId: session._id });
                let answeredCount = 0;
                let totalCount = questions.length || 5;

                for (const q of questions) {
                    const ans = (q.candidateAnswer || "").trim().toLowerCase();
                    // Check if candidate provided a meaningful response
                    if (ans && ans !== "idk" && ans !== "i don't know" && ans !== "skip" && ans !== "none" && ans.length > 3) {
                        answeredCount++;
                    }
                }

                if (answeredCount === 0) {
                    score = 15; // default fallback score requested by user
                    detailedFeedback = "The candidate completed the session but did not provide answers to the questions (e.g. responded with 'idk' or left them blank).";
                    strengths = [];
                    weaknesses = ["Did not provide answers to the interview questions."];
                    recommendation = "Reject";
                } else {
                    // Smart scaling from 15 to 60 based on responsiveness
                    score = 15 + Math.round((answeredCount / totalCount) * 45);
                    detailedFeedback = `The candidate provided responses to ${answeredCount} out of ${totalCount} questions. The automated grading service was temporarily offline, so a baseline score of ${score} has been assigned based on responsiveness. Please review their transcript answers manually in the Feedback section.`;
                    strengths = [`Successfully attempted ${answeredCount} of the interview questions.`];
                    weaknesses = ["Automated AI scorecard evaluation was temporarily offline."];
                    recommendation = score >= 50 ? "Hold" : "Reject";
                }
            } catch (fallbackErr) {
                console.error("Fallback grading calculation error:", fallbackErr);
                score = 15;
                detailedFeedback = "Automated AI grading was unavailable, and fallback grading calculations encountered an error.";
                recommendation = "Reject";
            }
        }

        // Save the evaluation in the database
        const InterviewEvaluation = require('../../models/InterviewEvaluation');
        const evalRecord = await InterviewEvaluation.create({
            roundId: session.interviewRoundId,
            evaluatorId: null, // null = AI
            isAiEvaluated: true,
            score,
            strengths,
            weaknesses,
            detailedFeedback
        });

        // Link evaluation to the round
        if (round && evalRecord) {
            round.evaluations = [evalRecord._id];
            await round.save();
        }

        // Update parent interview
        if (parentInterview) {
            const allRounds = await InterviewRound.find({ interviewId: parentInterview._id });
            if (allRounds.length > 1) {
                // Fetch all evaluations for these rounds
                const roundIds = allRounds.map(r => r._id);
                const allEvals = await InterviewEvaluation.find({ roundId: { $in: roundIds } });
                
                // Gather all scores
                let scores = [];
                let hasFail = false;
                
                allEvals.forEach(ev => {
                    scores.push(ev.score);
                    if (ev.score < 50) hasFail = true;
                });
                
                // Ensure current evaluation is represented if not in DB query results yet
                if (!allEvals.some(ev => ev.roundId.toString() === session.interviewRoundId.toString())) {
                    scores.push(score);
                    if (score < 50) hasFail = true;
                }
                
                const avgScore = scores.length > 0 ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : score;
                
                let concludedRec = 'None';
                if (hasFail || avgScore < 50) {
                    concludedRec = 'Reject';
                } else if (avgScore >= 75) {
                    concludedRec = 'Select';
                } else if (avgScore >= 60) {
                    concludedRec = 'Hold';
                } else {
                    concludedRec = 'Reject';
                }
                
                parentInterview.overallScore = avgScore;
                parentInterview.recommendation = concludedRec;
            } else {
                parentInterview.overallScore = score;
                parentInterview.recommendation = recommendation;
            }
            parentInterview.status = 'Completed';
            await parentInterview.save();
        }
    }

    // Create Audit Log
    await AuditLog.create({
        organizationId: session.organizationId,
        performedBy: userContext ? userContext.id : null,
        action: 'AI_INTERVIEW_SESSION_COMPLETE',
        details: `Completed AI Interview Session [${session._id}]`,
        ipAddress: clientInfo.ipAddress,
        userAgent: clientInfo.userAgent
    });

    return {
        success: true,
        message: 'AI Interview session successfully completed'
    };
};
