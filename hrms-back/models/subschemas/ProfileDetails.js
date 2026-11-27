const mongoose = require('mongoose');

const NoteSchema = new mongoose.Schema({
    text: { type: String, required: true },
    authorName: { type: String, required: true },
    authorRole: { type: String, required: true },
    createdAt: { type: Date, default: Date.now }
});

const DocumentSchema = new mongoose.Schema({
    name: { type: String, required: true },
    type: { type: String, required: true }, 
    sizeInBytes: { type: Number, required: true },
    uploadDate: { type: Date, default: Date.now },
    fileUrl: { type: String, required: true } 
});

const BankDetailsSchema = new mongoose.Schema({
    bankName: { type: String, default: '' },
    accountName: { type: String, default: '' },
    accountNumber: { type: String, default: '' },
    ifscCode: { type: String, default: '' },
    branch: { type: String, default: '' },
    accountType: { type: String, default: '' },
    cancelledCheque: { type: String, default: '' },
    status: { type: String, enum: ['Verified', 'Pending', 'Rejected'], default: 'Pending' }
}, { _id: false });

module.exports = { NoteSchema, DocumentSchema, BankDetailsSchema };