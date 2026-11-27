const Shift = require('../models/Shift');
const User = require('../models/User');
const AppError = require('../utils/AppError');

/**
 * Creates a shift.
 */
exports.createShift = async (userId, payload) => {
    const { name, startTime, endTime } = payload;

    if (!name || !startTime || !endTime) {
        throw new AppError('Shift name, start time, and end time are required', 400);
    }

    const shift = await Shift.create({
        name,
        startTime,
        endTime,
        createdBy: userId
    });

    return shift;
};

/**
 * Fetches all shifts.
 */
exports.getShifts = async () => {
    return await Shift.find({})
        .sort({ createdAt: -1 })
        .lean();
};

/**
 * Fetches a single shift by ID.
 */
exports.getShiftById = async (shiftId) => {
    const shift = await Shift.findById(shiftId).lean();
    if (!shift) {
        throw new AppError('Shift not found', 404);
    }
    return shift;
};

/**
 * Updates shift details, and propagates changes to all assigned users.
 */
exports.updateShift = async (shiftId, payload) => {
    const { name, startTime, endTime } = payload;

    const shift = await Shift.findById(shiftId);
    if (!shift) {
        throw new AppError('Shift not found', 404);
    }

    if (name !== undefined) shift.name = name;
    if (startTime !== undefined) shift.startTime = startTime;
    if (endTime !== undefined) shift.endTime = endTime;

    await shift.save();

    // Propagate shift updates automatically to all assigned employees
    const shiftTiming = `${shift.startTime} - ${shift.endTime}`;
    await User.updateMany(
        { 'profile.employment.shiftId': shiftId },
        {
            $set: {
                'profile.employment.shiftName': shift.name,
                'profile.employment.shiftTiming': shiftTiming
            }
        }
    );

    return shift;
};

/**
 * Safely deletes a shift. Prevents deletion if employees are currently assigned.
 */
exports.deleteShift = async (shiftId) => {
    const assignedCount = await User.countDocuments({ 'profile.employment.shiftId': shiftId });
    if (assignedCount > 0) {
        throw new AppError('Cannot delete shift: employees are currently assigned to this shift', 400);
    }

    const shift = await Shift.findById(shiftId);
    if (!shift) {
        throw new AppError('Shift not found', 404);
    }

    await shift.deleteOne();
    return true;
};
