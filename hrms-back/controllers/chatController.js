const ChatSession = require('../models/ChatSession');
const KnowledgeItem = require('../models/KnowledgeItem');
const ChatAnalytics = require('../models/ChatAnalytics');
const { 
    generateEmbedding, 
    generateChatCompletion, 
    generateChatStreamCompletion 
} = require('../services/geminiService');

// Helper function to generate a random session ID if not provided
function generateSessionId() {
    return 'sess_' + Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15);
}

// Compute cosine similarity between two vector arrays
function calculateCosineSimilarity(vecA, vecB) {
    if (!vecA || !vecB || vecA.length === 0 || vecB.length === 0 || vecA.length !== vecB.length) {
        return 0;
    }
    let dotProduct = 0;
    let magnitudeA = 0;
    let magnitudeB = 0;
    
    for (let i = 0; i < vecA.length; i++) {
        dotProduct += vecA[i] * vecB[i];
        magnitudeA += vecA[i] * vecA[i];
        magnitudeB += vecB[i] * vecB[i];
    }
    
    if (magnitudeA === 0 || magnitudeB === 0) {
        return 0;
    }
    
    return dotProduct / (Math.sqrt(magnitudeA) * Math.sqrt(magnitudeB));
}

const STOPWORDS = new Set([
    'what', 'how', 'where', 'when', 'who', 'whom', 'which', 'why',
    'can', 'could', 'would', 'should', 'will', 'shall', 'must',
    'the', 'this', 'that', 'these', 'those', 'there', 'here',
    'and', 'but', 'for', 'our', 'you', 'your', 'his', 'her', 'its', 'their',
    'are', 'was', 'were', 'been', 'have', 'has', 'had', 'hasn', 'haven',
    'with', 'about', 'from', 'into', 'onto', 'upon', 'than'
]);

// Fallback keyword-matching search if vector embeddings are unavailable
function performKeywordFallbackSearch(query, items) {
    const lowerQuery = query.toLowerCase();
    const scoredItems = items.map(item => {
        let score = 0;
        const lowerTitle = item.title.toLowerCase();
        const lowerContent = item.content.toLowerCase();
        
        // Simple token matching
        const words = lowerQuery.split(/\s+/);
        words.forEach(word => {
            const cleanWord = word.replace(/[^a-z0-9]/g, '');
            if (cleanWord.length > 2 && !STOPWORDS.has(cleanWord)) {
                if (lowerTitle.includes(cleanWord)) score += 10;
                if (lowerContent.includes(cleanWord)) score += 2;
            }
        });
        
        return { item, score };
    });
    
    // Sort and filter out zero scores, returning top 3
    return scoredItems
        .filter(x => x.score > 0)
        .sort((a, b) => b.score - a.score)
        .slice(0, 3)
        .map(x => x.item);
}

// Asymmetric non-blocking logger for Chat analytics and rolling memory summaries
async function logAnalyticsAndTriggerSummary(session, message, sessionId, role, page, redirectPath, isFallback) {
    try {
        // 1. Log query analytics
        await ChatAnalytics.create({
            query: message,
            sessionId: sessionId,
            userRole: role || "Employee",
            currentPage: page || "/",
            matchedModules: redirectPath ? [redirectPath] : [],
            hasContactRedirect: redirectPath === '/contact',
            isFallback: isFallback
        });
        
        // 2. Trigger rolling summary generator if chat > 8 messages
        if (session.messages.length > 8) {
            console.log('🔄 Chat history size exceeded limit. Condensing session summary in background...');
            const summaryPrompt = `Summarize the following chat history conversation into a brief rolling memory summary (maximum 3 sentences) capturing all core topics, asked features, and requirements. Keep it compact.
History:
${session.messages.map(m => `${m.sender === 'user' ? 'User' : 'Assistant'}: ${m.text}`).join('\n')}

Summary:`;
            const summaryText = await generateChatCompletion(summaryPrompt, "You are a rolling summary assistant. Write a max 3 sentence summary of the chat history.");
            if (summaryText) {
                session.summary = summaryText;
                session.messages = session.messages.slice(-4); // retain only the last 4 turns
                await session.save();
                console.log('✅ Background chat memory summarized successfully.');
            }
        }
    } catch (err) {
        console.error('⚠️ Failed to log analytics or summarize history in background:', err.message);
    }
}

/**
 * Handle user chat message requests (POST /api/chat)
 * Performs RAG retrieval + conversation memory + Gemini API completions.
 * Supports token streaming via SSE and structural page/role adaptations.
 */

exports.handleChatMessage = async (req, res, next) => {
    try {
        const { message, sessionId, currentPage, role, stream } = req.body;
        
        if (!message || typeof message !== 'string') {
            return res.status(400).json({ error: "A valid message text is required." });
        }

        // 1. Retrieve or generate active Session ID
        const activeSessionId = sessionId || generateSessionId();
        
        let session = await ChatSession.findOne({ sessionId: activeSessionId });
        if (!session) {
            session = await ChatSession.create({ sessionId: activeSessionId, messages: [] });
        }

        // 2. Perform Hybrid structured RAG search
        let contextItems = [];
        const allItems = await KnowledgeItem.find();
        let redirectPath = null;
        let redirectMessage = null;

        const lowerMessage = message.toLowerCase();

        // Check for Contact or Customer Support Intent Naturally
        const hasContactKeyword = 
            lowerMessage.includes('contact') || 
            lowerMessage.includes('support') || 
            lowerMessage.includes('assistance') ||
            lowerMessage.includes('reach') ||
            lowerMessage.includes('email') || 
            lowerMessage.includes('phone') || 
            lowerMessage.includes('call us') ||
            lowerMessage.includes('help from hr') ||
            lowerMessage.includes('help desk') ||
            lowerMessage.includes('address') ||
            lowerMessage.includes('office') ||
            lowerMessage.includes('billing questions');

        if (hasContactKeyword) {
            redirectPath = '/contact';
            redirectMessage = "🚀 **Redirecting to Contact page...**";
        }
        
        if (allItems.length > 0) {
            // Generate query embedding
            const queryEmbedding = await generateEmbedding(message);
            
            if (queryEmbedding.length > 0) {
                // Compute similarity against all pre-computed items
                const scored = allItems.map(item => {
                    const similarity = calculateCosineSimilarity(queryEmbedding, item.embedding);
                    return { item, similarity };
                });
                
                // Sort by similarity and pick top 3 matches (threshold above 0.35 to ensure relevance)
                contextItems = scored
                    .filter(x => x.similarity > 0.35)
                    .sort((a, b) => b.similarity - a.similarity)
                    .slice(0, 3)
                    .map(x => x.item);
            }
            
            // Keyword Hybrid search fallback / additions using Mongoose Text Search if vector scores are low
            if (contextItems.length === 0) {
                // Semantic index search
                const textSearchMatches = await KnowledgeItem.find(
                    { $text: { $search: message } },
                    { score: { $meta: "textScore" } }
                ).sort({ score: { $meta: "textScore" } }).limit(2);
                
                if (textSearchMatches && textSearchMatches.length > 0) {
                    contextItems = textSearchMatches;
                } else {
                    contextItems = performKeywordFallbackSearch(message, allItems);
                }
            }

            // Semantic RAG Check: If top match is Customer Support or Contact, confirm redirect only if explicit intent is present
            if (contextItems.length > 0 && contextItems[0].path === '/contact') {
                if (hasContactKeyword) {
                    redirectPath = '/contact';
                    redirectMessage = "🚀 **Redirecting to Contact page...**";
                }
            }
        }

        // 3. Assemble knowledge base context structurally
        let contextString = "";
        if (contextItems.length > 0) {
            contextString = contextItems.map(item => {
                return `- **Module**: ${item.moduleName || item.title} (Path: ${item.path || 'N/A'})\n` +
                       `  - Description: ${item.content}\n` +
                       `  - Workflow: ${item.workflow || 'N/A'}\n` +
                       `  - Page Context: ${item.pageDescription || 'N/A'}\n` +
                       `  - Role-Specific Workflow Actions:\n` +
                       `    - Employee: ${item.roleSpecificActions?.Employee || 'N/A'}\n` +
                       `    - Manager: ${item.roleSpecificActions?.Manager || 'N/A'}\n` +
                       `    - HR: ${item.roleSpecificActions?.HR || 'N/A'}\n` +
                       `    - Admin: ${item.roleSpecificActions?.Admin || 'N/A'}`;
            }).join('\n\n');
        } else {
            contextString = "No specific database matching found for this query.";
        }

       

        // 4. Extract conversation history & rolling summaries (past topics condensed)
        const recentMessages = session.messages.slice(-4); // retain only the last 4 turns
        const historyString = recentMessages.map(msg => {
            return `${msg.sender === 'user' ? 'User' : 'Assistant'}: ${msg.text}`;
        }).join('\n');
        
        const summaryContext = session.summary 
            ? `PAST DISCUSSION SUMMARY (ROLLING MEMORY): ${session.summary}\n\n` 
            : '';

        // 5. System instructions for absolute brand safety and guidance compliance
        const activeRole = role || 'Employee';
        const activePage = currentPage || '/';

        const systemInstruction = `You are an intelligent, professional, and polite HRM website assistant for HRMS Portal.
Only answer questions regarding the HRMS platform, policies, or navigation paths.
Be helpful, direct, and keep responses concise and structured.

ACTIVE CONTEXT PARAMETERS:
* User Role: ${activeRole}
* Current Page Route: ${activePage}

INSTRUCTIONS FOR ROLE & PAGE AWARENESS:
1. Since the user's role is "${activeRole}", focus your answer specifically on the permissions, actions, and workflows available for a "${activeRole}".
2. Since the user is currently visiting the route "${activePage}", prioritize answering questions in relation to this page. Explain features or steps relevant to "${activePage}" if appropriate.
3. Keep responses highly personalized and direct to their role's permissions.

CRITICAL RULES:
1. Use the provided WEBSITE KNOWLEDGE BASE CONTEXT below to answer the user.
2. Guide users step-by-step using actual menu navigation paths (e.g. Dashboard -> Leave Section).
3. DO NOT output raw website path URL strings (like /contact, /settings, /signup, etc.) in your text response. Instead, describe them using natural menu descriptions (e.g. 'the Contact link in the header', 'the Settings option in the sidebar').
4. Always prioritize information from the WEBSITE KNOWLEDGE BASE CONTEXT when relevant. If the requested information exists in the knowledge base, answer using that information. If the user's question is a general knowledge, educational, technical, scientific, programming, AI, ML, NLP, mathematics, or other general question, answer it using your general knowledge only and do not relate the answer to HRMS workflows, dashboards, permissions, user roles, navigation paths, or platform features unless the user explicitly asks about them. For platform-specific questions, never invent features, policies, workflows, navigation paths, or permissions that are not present in the knowledge base. If the information is not available in the knowledge base, politely recommend contacting HR or visiting the Contact page.
5. Never make up paths, features, policies, or email directories not present in the context.
6. When explaining how to access the Contact page, write the response in an optimized way by bolding important keywords exactly like this:
"To access the **Contact page**, you can click the **'Contact'** link in the **top navigation header** on the **homepage**, or

click the **'Contact Us'** link in the **footer** at the bottom of any **platform screen**."
7. If the user expresses intent to visit support, contact HR for help, or go to the contact page, you must answer naturally and silently allow redirection.`;

        // 6. Assembled final prompt
        const prompt = `WEBSITE KNOWLEDGE BASE CONTEXT:
${contextString}

${summaryContext}CONVERSATION HISTORY:
${historyString || "No previous history."}

CURRENT USER QUERY:
User: ${message}

Assistant:`;

        // 7. Handle Stream vs Standard REST Responses
        if (stream === true || stream === 'true') {
            const streamResult = await generateChatStreamCompletion(prompt, systemInstruction);
            
            if (streamResult && streamResult.stream) {
                // Setup SSE Streaming Headers
                res.setHeader('Content-Type', 'text/event-stream');
                res.setHeader('Cache-Control', 'no-cache');
                res.setHeader('Connection', 'keep-alive');
                res.flushHeaders(); // Send headers instantly
                
                let completeText = "";
                
                for await (const chunk of streamResult.stream) {
                    const chunkText = chunk.text();
                    completeText += chunkText;
                    res.write(`data: ${JSON.stringify({ text: chunkText })}\n\n`);
                }
                
                // End of stream - flush session ID & redirection metadata
                res.write(`data: ${JSON.stringify({ 
                    done: true, 
                    sessionId: activeSessionId,
                    redirectPath: redirectPath,
                    redirectMessage: redirectMessage
                })}\n\n`);
                res.end();
                
                // Save conversation logs asynchronously
                session.messages.push({ sender: 'user', text: message });
                session.messages.push({ sender: 'bot', text: completeText });
                await session.save();
                
                // Perform analytics logging & background rolling summaries asynchronously
                logAnalyticsAndTriggerSummary(session, message, activeSessionId, activeRole, activePage, redirectPath, false);
                return;
            }
        }

        // Standard REST Completion (If stream is false or fails)
        const aiResponse = await generateChatCompletion(prompt, systemInstruction);

        // Save conversation history to MongoDB
        session.messages.push({ sender: 'user', text: message });
        session.messages.push({ sender: 'bot', text: aiResponse });
        await session.save();

        // Perform analytics logging & background rolling summaries asynchronously
        logAnalyticsAndTriggerSummary(session, message, activeSessionId, activeRole, activePage, redirectPath, false);

        // Return JSON payload
        res.status(200).json({
            text: aiResponse,
            sessionId: activeSessionId,
            redirectPath: redirectPath,
            redirectMessage: redirectMessage
        });

    } catch (err) {
        console.error('❌ Chatbot Controller Error:', err);
        res.status(500).json({ 
            text: "Sorry, I encountered an internal error. Please try again or visit the Contact page for assistance.", 
            error: err.message 
        });
    }
};

/**
 * Reset chat session (GET /api/chat/clear/:sessionId)
 */
exports.clearChatHistory = async (req, res, next) => {
    try {
        const { sessionId } = req.params;
        if (!sessionId) {
            return res.status(400).json({ error: "Session ID is required to clear history." });
        }
        
        await ChatSession.deleteOne({ sessionId });
        res.status(200).json({ message: "Chat session history successfully cleared." });
    } catch (err) {
        console.error('❌ Failed to clear chat history:', err);
        res.status(500).json({ error: err.message });
    }
};
