const User = require('../models/User');
const Attendance = require('../models/Attendance');

exports.kioskAttendance = async (req, res) => {
    // The Security Lock
    if (process.env.NODE_ENV === 'production') {
        return res.status(403).json({ error: "Dev routes disabled in production" });
    }

    try {
        const { employeeId, action } = req.body;

        if (!employeeId) {
            return res.status(400).json({ error: "Employee ID is required" });
        }
        if (!['IN', 'OUT'].includes(action)) {
            return res.status(400).json({ error: "Invalid action. Must be IN or OUT" });
        }

        // Look up the User by employeeId
        const user = await User.findOne({ employeeId });
        if (!user) {
            return res.status(404).json({ error: `Employee with ID ${employeeId} not found` });
        }

        const today = new Date();
        const dateString = today.toLocaleDateString('en-CA'); // Outputs strict YYYY-MM-DD in server local time

        if (action === 'IN') {
            // Check for today's Attendance document
            const existingRecord = await Attendance.findOne({ user: user._id, dateString });
            if (existingRecord) {
                return res.status(400).json({ error: `${user.name} (ID: ${employeeId}) is already clocked IN today` });
            }

            // Create it
            const newRecord = await Attendance.create({
                user: user._id,
                dateString,
                status: 'Present',
                workFormat: 'Office',
                checkInTime: today
            });

            return res.status(201).json({
                success: true,
                message: `Successfully Clocked IN: ${user.name} (${employeeId}) at ${today.toLocaleTimeString()}`,
                employee: {
                    id: user._id,
                    name: user.name,
                    employeeId: user.employeeId
                },
                record: newRecord
            });
        } else if (action === 'OUT') {
            // Find today's Attendance document
            const existingRecord = await Attendance.findOne({ user: user._id, dateString });
            if (!existingRecord) {
                return res.status(400).json({ error: `No active clock-in record found for ${user.name} (${employeeId}) today. Please clock in first.` });
            }
            if (existingRecord.checkOutTime) {
                return res.status(400).json({ error: `${user.name} (${employeeId}) has already clocked OUT today.` });
            }

            // Set clockOut and calculate work hours
            existingRecord.checkOutTime = today;
            // The model's pre-save middleware calculates totalWorkedMinutes automatically.
            await existingRecord.save();

            const totalWorkedMinutes = existingRecord.totalWorkedMinutes || Math.floor((today - existingRecord.checkInTime) / 60000);
            const workHours = (totalWorkedMinutes / 60).toFixed(2);

            return res.status(200).json({
                success: true,
                message: `Successfully Clocked OUT: ${user.name} (${employeeId}) at ${today.toLocaleTimeString()}. Worked ${workHours} hours.`,
                employee: {
                    id: user._id,
                    name: user.name,
                    employeeId: user.employeeId
                },
                workHours,
                record: existingRecord
            });
        }
    } catch (error) {
        console.error("Kiosk attendance error:", error);
        return res.status(500).json({ error: error.message || "Internal server error" });
    }
};
