const mongoose = require('mongoose');

const payrollLockSchema = new mongoose.Schema({
    key: {
        type: String,
        required: true,
        unique: true
    },
    acquiredAt: {
        type: Date,
        default: Date.now
    }
});

module.exports = mongoose.model('PayrollLock', payrollLockSchema);
