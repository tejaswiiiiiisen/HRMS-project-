const mongoose = require('mongoose');

const invoiceSchema = new mongoose.Schema({
    invoiceNumber: { type: String, required: true, unique: true }, // e.g. INV-20240617-1234
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true },
    company: { type: mongoose.Schema.Types.ObjectId, ref: 'Company', required: false },
    amount: { type: Number, required: true },
    pdfPath: { type: String, required: true }, // The local path where the PDF is saved
    issueDate: { type: Date, default: Date.now },
    dueDate: { type: Date, required: true }
}, { timestamps: true });

module.exports = mongoose.model('Invoice', invoiceSchema);
