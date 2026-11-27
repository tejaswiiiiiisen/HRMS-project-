const { GoogleGenerativeAI } = require('@google/generative-ai');

const apiKey = process.env.GEMINI_API_KEY;
let genAI = null;

if (apiKey) {
    try {
        genAI = new GoogleGenerativeAI(apiKey);
        console.log('🤖 Google Gemini AI client initialized successfully.');
    } catch (err) {
        console.error('❌ Failed to initialize Google Gemini AI client:', err.message);
    }
} else {
    console.warn('⚠️  Warning: GEMINI_API_KEY is not defined in your backend .env file. The chatbot will run in high-performance keyword-matching fallback mode.');
}

let activeEmbeddingModel = "text-embedding-004";
let activeCompletionModel = "gemini-2.5-flash";

/**
 * Generate vector embeddings for a given text query.
 * Self-healing design: dynamically switches to supported fallback models (gemini-embedding-001, embedding-001)
 * if the premium 'gemini-embedding-2' returns a 404 or support error in the target environment.
 * 
 * @param {string} text - The input query string
 * @returns {Promise<number[]>} - The dimension vector array
 */
async function generateEmbedding(text) {
    if (!genAI || !text) {
        return [];
    }

    // 1. Try currently set active embedding model
    try {
        const model = genAI.getGenerativeModel({ model: activeEmbeddingModel }, { apiVersion: 'v1' });
        const result = await model.embedContent(text);

        if (result && result.embedding && result.embedding.values) {
            return result.embedding.values;
        }
    } catch (err) {
        if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('Quota') || err.message.includes('limit')) {
            console.warn(`⚠️  Gemini embedding API quota exceeded (429). Falling back to local keyword search.`);
            return [];
        }
        console.warn(`⚠️  Gemini embedding model "${activeEmbeddingModel}" failed:`, err.message);

        // 2. Fallback Attempt A: 'gemini-embedding-001' (Standard stable fallback)
        if (activeEmbeddingModel === "text-embedding-004") {
            console.log('🔄 Attempting embedding API fallback to "gemini-embedding-001"...');
            try {
                const fallbackModel = genAI.getGenerativeModel({ model: "gemini-embedding-001" }, { apiVersion: 'v1' });
                const result = await fallbackModel.embedContent(text);

                if (result && result.embedding && result.embedding.values) {
                    activeEmbeddingModel = "gemini-embedding-001";
                    console.log('✅ Fallback successful! Saved active embedding model as "gemini-embedding-001".');
                    return result.embedding.values;
                }
            } catch (fallbackErr) {
                console.error('❌ Fallback to "gemini-embedding-001" failed:', fallbackErr.message);
            }
        }

        // 3. Fallback Attempt B: 'embedding-001'
        if (activeEmbeddingModel !== "embedding-001") {
            console.log('🔄 Attempting embedding API fallback to "embedding-001"...');
            try {
                const fallbackModel2 = genAI.getGenerativeModel({ model: "embedding-001" }, { apiVersion: 'v1' });
                const result = await fallbackModel2.embedContent(text);

                if (result && result.embedding && result.embedding.values) {
                    activeEmbeddingModel = "embedding-001";
                    console.log('✅ Fallback successful! Saved active embedding model as "embedding-001".');
                    return result.embedding.values;
                }
            } catch (fallbackErr2) {
                console.error('❌ Fallback to "embedding-001" failed:', fallbackErr2.message);
            }
        }
    }

    return [];
}

/**
 * Request a chat response.
 * Self-healing design: dynamically switches to supported fallback completion models (gemini-2.5-flash, gemini-flash-latest)
 * if 'gemini-3.5-flash' returns an availability or API 404 error.
 * 
 * @param {string} prompt - The assembled chat prompt including context and history
 * @param {string} systemInstruction - Guiding behavioral rules for the AI
 * @returns {Promise<string>} - The generated AI assistant text response
 */
async function generateChatCompletion(prompt, systemInstruction = '') {
    if (!genAI) {
        return getFallbackKeywordResponse(prompt);
    }

    const finalPrompt = systemInstruction ? `System Instruction: ${systemInstruction}\n\nUser Request: ${prompt}` : prompt;

    // 1. Try active completion model
    try {
        const model = genAI.getGenerativeModel({
            model: activeCompletionModel
        });

        const result = await model.generateContent({
            contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
            generationConfig: {
                temperature: 0.3,
                topP: 0.95,
                maxOutputTokens: 4096, // Raised to 4096 to prevent reasoning token starvation (thinking process uses tokens)
            }
        });

        if (result && result.response) {
            const usage = result.response.usageMetadata;
            if (usage && usage.totalTokenCount) {
                trackTokenUsage(usage.totalTokenCount);
            }
            const responseText = result.response.text();
            if (responseText) {
                return responseText.trim();
            }
        }
        throw new Error("Empty response received from Gemini completion API.");
    } catch (err) {
        if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('Quota') || err.message.includes('limit')) {
            console.warn(`⚠️  Gemini completion API quota exceeded (429). Falling back to local keyword chatbot.`);
            return getFallbackKeywordResponse(prompt);
        }
        console.warn(`⚠️  Gemini completion model "${activeCompletionModel}" failed:`, err.message);
        // 2. Fallback Attempt A: 'gemini-1.5-flash'
        if (activeCompletionModel === "gemini-2.5-flash") {
            console.log('🔄 Attempting completion API fallback to "gemini-1.5-flash"...');
            try {
                const modelFallback = genAI.getGenerativeModel({
                    model: "gemini-1.5-flash"
                });
                const result = await modelFallback.generateContent({
                    contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
                    generationConfig: { temperature: 0.3, topP: 0.95, maxOutputTokens: 4096 }
                });
                if (result && result.response) {
                    const usage = result.response.usageMetadata;
                    if (usage && usage.totalTokenCount) {
                        trackTokenUsage(usage.totalTokenCount);
                    }
                    const responseText = result.response.text();
                    if (responseText) {
                        activeCompletionModel = "gemini-1.5-flash";
                        console.log('✅ Fallback successful! Saved active completion model as "gemini-1.5-flash".');
                        return responseText.trim();
                    }
                }
            } catch (fallbackErr) {
                console.error('❌ Fallback to "gemini-1.5-flash" failed:', fallbackErr.message);
            }
        }

        // 3. Fallback Attempt B: 'gemini-1.5-pro'
        if (activeCompletionModel !== "gemini-1.5-pro") {
            console.log('🔄 Attempting completion API fallback to "gemini-1.5-pro"...');
            try {
                const modelFallback2 = genAI.getGenerativeModel({
                    model: "gemini-1.5-pro"
                });
                const result = await modelFallback2.generateContent({
                    contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
                    generationConfig: { temperature: 0.3, topP: 0.95, maxOutputTokens: 4096 }
                });
                if (result && result.response) {
                    const usage = result.response.usageMetadata;
                    if (usage && usage.totalTokenCount) {
                        trackTokenUsage(usage.totalTokenCount);
                    }
                    const responseText = result.response.text();
                    if (responseText) {
                        activeCompletionModel = "gemini-1.5-pro";
                        console.log('✅ Fallback successful! Saved active completion model as "gemini-1.5-pro".');
                        return responseText.trim();
                    }
                }
            } catch (fallbackErr2) {
                console.error('❌ Fallback to "gemini-1.5-pro" failed:', fallbackErr2.message);
            }
        }

        return getFallbackKeywordResponse(prompt);
    }
}

async function generateChatStreamCompletion(prompt, systemInstruction = '') {
    if (!genAI) {
        return null;
    }

    const finalPrompt = systemInstruction ? `System Instruction: ${systemInstruction}\n\nUser Request: ${prompt}` : prompt;

    try {
        const model = genAI.getGenerativeModel({
            model: activeCompletionModel
        });

        const resultStream = await model.generateContentStream({
            contents: [{ role: 'user', parts: [{ text: finalPrompt }] }],
            generationConfig: {
                temperature: 0.3,
                topP: 0.95,
                maxOutputTokens: 4096,
            }
        });

        return resultStream;
    } catch (err) {
        if (err.message.includes('429') || err.message.includes('quota') || err.message.includes('Quota') || err.message.includes('limit')) {
            console.warn(`⚠️  Gemini stream completion API quota exceeded (429). Falling back to non-streaming fallback.`);
            return null;
        }
        console.warn(`⚠️  Gemini stream completion model "${activeCompletionModel}" failed:`, err.message);
        return null;
    }
}

/**
 * A highly sophisticated local rule-based keyword matching chatbot fallback.
 * Takes effect automatically if the GEMINI_API_KEY is missing or if the API rate limits/errors out.
 */
function getFallbackKeywordResponse(prompt) {
    const lowerPrompt = prompt.toLowerCase();

    // Extract the active user query portion to prevent false matches with prompt instructions/context
    let userQueryPart = lowerPrompt;
    if (lowerPrompt.includes('user message:')) {
        const parts = lowerPrompt.split('user message:');
        userQueryPart = parts[parts.length - 1];
    } else if (lowerPrompt.includes('user request:')) {
        const parts = lowerPrompt.split('user request:');
        userQueryPart = parts[parts.length - 1];
    } else if (lowerPrompt.includes('current user query:')) {
        const parts = lowerPrompt.split('current user query:');
        userQueryPart = parts[parts.length - 1];
    }

    // Helper regex to match whole words safely
    const containsWord = (word) => new RegExp(`\\b${word}\\b`).test(userQueryPart);

    // Check for Contact or Support
    if (containsWord('contact') ||
        containsWord('support') ||
        containsWord('reach') ||
        containsWord('email') ||
        containsWord('phone') ||
        containsWord('address') ||
        containsWord('office')) {
        return `To access the **Contact page**, you can click the **'Contact'** link in the **top navigation header** on the **homepage**, or\n\nclick the **'Contact Us'** link in the **footer** at the bottom of any **platform screen**.`;
    }

    // Check for Leaves / Holidays (Preventing 'off' in 'office' or 'official' collision)
    if (containsWord('leave') ||
        containsWord('leaves') ||
        containsWord('holiday') ||
        containsWord('holidays') ||
        containsWord('vacation') ||
        containsWord('off') ||
        userQueryPart.includes('time off') ||
        userQueryPart.includes('days off')) {
        return `📅 **Leaves & Time Off**\n\nTo apply for a leave request:\n1. Navigate to the **Dashboard** -> **Leave Section** from the main navigation menu.\n2. Click on **Apply Leave**.\n3. Choose your leave type (e.g. *Casual, Sick, LOP*), enter the start and end dates, specify a reason, and click **Submit**.\n\n*Note: Your manager will receive a notification immediately to review and approve/reject your request.*`;
    }

    // Check for Payroll / Salary slips
    if (containsWord('payroll') ||
        containsWord('salary') ||
        containsWord('slip') ||
        containsWord('slips') ||
        containsWord('earnings') ||
        containsWord('pay') ||
        containsWord('payment')) {
        return `💰 **Payroll & Salary Slips**\n\nTo view and download your salary slips:\n1. Navigate to the **Payroll** section in the side menu.\n2. Click on **Salary Slips** or **My Payroll**.\n3. Select the desired month and click **Download** to retrieve a compliant PDF salary slip.\n\n*Note: Allowances, dynamic deductions, and loans (if any) are automatically accounted for.*`;
    }

    // Check for Attendance / Clock in
    if (containsWord('attendance') ||
        containsWord('clock') ||
        containsWord('checkin') ||
        containsWord('checkout') ||
        userQueryPart.includes('clock in') ||
        userQueryPart.includes('clock out') ||
        userQueryPart.includes('time sheet')) {
        return `⏱️ **Attendance & Clocking Hours**\n\nTo manage your daily attendance:\n1. Head to the **Attendance** dashboard.\n2. Click **Clock In** to record your entry time.\n3. Make sure to click **Clock Out** before leaving to log your exact working hours.\n4. You can review your historical attendance logs and monthly clock-in sheets directly on the page.`;
    }

    // Check for Loans / Advance salary
    if (containsWord('loan') ||
        containsWord('loans') ||
        containsWord('advance') ||
        containsWord('emi')) {
        return `💵 **Advance Loans & EMI**\n\nTo request advance salary or view loan statuses:\n1. Go to the **Loans** module in your platform dashboard.\n2. Click **Request Loan**.\n3. Select your desired loan amount and tenure. The system will show your calculated EMI dynamically.\n4. Submit the request for HR review. Approved EMIs will be auto-deducted during the payroll run.`;
    }

    // Check for Assets
    if (containsWord('asset') ||
        containsWord('assets') ||
        containsWord('laptop') ||
        containsWord('gear') ||
        containsWord('hardware')) {
        return `💻 **Corporate Asset Management**\n\nTo check your allocated hardware (laptops, screens, office chairs):\n1. Open the **Assets** registry section.\n2. View the details of physical items checked out to you under your registry.\n3. Ensure all serial numbers match for security compliance.`;
    }

    // Check for Tasks / Board (Preventing 'board' in 'keyboard' collision)
    if (containsWord('task') ||
        containsWord('tasks') ||
        containsWord('project') ||
        containsWord('projects') ||
        containsWord('sprint') ||
        containsWord('kanban') ||
        userQueryPart.includes('task board') ||
        userQueryPart.includes('sprint board') ||
        (containsWord('board') && !containsWord('keyboard') && !containsWord('notice'))) {
        return `📋 **Projects & Task Management**\n\nTo update active work tasks:\n1. Navigate to the **Tasks** or **Projects** tab in the sidebar.\n2. Use the Kanban sprint board to drag and drop active tasks between columns (*Pending, In Progress, Review, Completed*).\n3. Assign tasks or log project milestones seamlessly.`;
    }

    // Check for Notice Board
    if (containsWord('notice') ||
        containsWord('notices') ||
        containsWord('announcement') ||
        containsWord('announcements') ||
        containsWord('news')) {
        return `📢 **Notice Board**\n\nTo see corporate updates, head to the **Notices** section where active announcements and admin bulletins are listed chronologically.`;
    }

    // Check for standard greetings
    if (containsWord('hi') ||
        containsWord('hello') ||
        containsWord('hey') ||
        containsWord('greetings')) {
        return `Hello! 👋 I am the **HRMS AI Assistant**.\n\nI can help you navigate the platform and answer questions regarding:\n* 📅 **Leaves & Time Off**\n* ⏱️ **Clocking Attendance**\n* 💰 **Payroll & Salary slips**\n* 💵 **Advance Salary Loans**\n* 📋 **Task Kanban Boards**\n* 💻 **Asset Allocations**\n\nFeel free to ask a question!`;
    }

    // If query is totally unsupported or if key is missing and none of the triggers matched
    return `Sorry, I could not find this information. Please visit the [Contact page](/contact) for further assistance.`;
}

async function trackTokenUsage(tokensCount) {
    try {
        const mongoose = require('mongoose');
        if (mongoose.connection && mongoose.connection.readyState === 1) {
            const db = mongoose.connection.db;
            const coll = db.collection('ai_token_tracker');
            await coll.updateOne(
                { id: 'global_budget' },
                {
                    $inc: { usedTokens: tokensCount },
                    $setOnInsert: { budget: 1000000 }
                },
                { upsert: true }
            );
        }
    } catch (e) {
        console.error('Error tracking token usage:', e);
    }
}

async function getTokenStatus() {
    try {
        const mongoose = require('mongoose');
        if (mongoose.connection && mongoose.connection.readyState === 1) {
            const db = mongoose.connection.db;
            const coll = db.collection('ai_token_tracker');
            const data = await coll.findOne({ id: 'global_budget' });
            if (data) {
                const budget = typeof data.budget === 'number' ? data.budget : 1000000;
                const used = typeof data.usedTokens === 'number' ? data.usedTokens : 0;
                const remaining = Math.max(0, budget - used);
                return {
                    used: used,
                    remaining: remaining,
                    total: budget
                };
            }
        }
    } catch (e) {
        console.error('Error getting token status:', e);
    }
    return {
        used: 0,
        remaining: 1000000,
        total: 1000000
    };
}

module.exports = {
    generateEmbedding,
    generateChatCompletion,
    generateChatStreamCompletion,
    getTokenStatus,
    trackTokenUsage
};
