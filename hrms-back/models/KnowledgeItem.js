const mongoose = require('mongoose');

const knowledgeItemSchema = new mongoose.Schema({
    organizationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Company',
        default: null,
        index: true
    },
    title: { 
        type: String, 
        required: true,
        trim: true
    },
    content: { 
        type: String, 
        required: true 
    },
    path: { 
        type: String,
        trim: true
    },
    category: { 
        type: String,
        enum: ['navigation', 'module', 'policy', 'faq'],
        default: 'module'
    },
    moduleName: {
        type: String,
        trim: true
    },
    workflow: {
        type: String,
        trim: true
    },
    roleSpecificActions: {
        Employee: { type: String, default: "" },
        Manager: { type: String, default: "" },
        HR: { type: String, default: "" },
        Admin: { type: String, default: "" }
    },
    pageDescription: {
        type: String,
        trim: true
    },
    embedding: { 
        type: [Number], // Storing text embeddings for RAG vector search
        default: []
    }
}, { 
    timestamps: true 
});

// Index title and category for high-speed keyword search fallback
knowledgeItemSchema.index({ title: 'text', content: 'text' });

module.exports = mongoose.model('KnowledgeItem', knowledgeItemSchema);
