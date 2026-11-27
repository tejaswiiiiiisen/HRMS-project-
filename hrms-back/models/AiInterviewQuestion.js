const mongoose = require('mongoose');

const aiInterviewQuestionSchema = new mongoose.Schema({
    sessionId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'AiInterviewSession',
        required: [true, 'Session ID is required'],
        index: true
    },
    sequence: {
        type: Number,
        required: [true, 'Question sequence number is required']
    },
    question: {
        type: String,
        required: [true, 'Question text is required']
    },
    questionType: {
        type: String,
        enum: ['Behavioral', 'Technical', 'General', 'HR', 'Scenario Based'],
        default: 'General'
    },
    aiGenerated: {
        type: Boolean,
        default: true
    },
    candidateAnswer: {
        type: String,
        default: ''
    },
    answerTimestamp: {
        type: Date
    }
}, {
    timestamps: true
});

// Optimize queries searching questions by sequence in a session
aiInterviewQuestionSchema.index({ sessionId: 1, sequence: 1 }, { unique: true });

module.exports = mongoose.model('AiInterviewQuestion', aiInterviewQuestionSchema);
