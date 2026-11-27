const mongoose = require('mongoose');
const path = require('path');
require('dotenv').config({ path: 'c:/Users/ASUS/OneDrive/Desktop/hrms/hrms-back/.env' });

const email = process.argv[2];

if (!email) {
    console.error("Please provide an email address. Example: node make-admin.js user@example.com");
    process.exit(1);
}

async function run() {
    try {
        const mongoUri = process.env.MONGO_URI;
        if (!mongoUri) {
            console.error("MONGO_URI not found in .env");
            process.exit(1);
        }

        console.log(`Connecting to MongoDB...`);
        await mongoose.connect(mongoUri);
        console.log("Connected successfully!");

        const User = require('c:/Users/ASUS/OneDrive/Desktop/hrms/hrms-back/models/User');
        const user = await User.findOne({ email: email.toLowerCase() });

        if (!user) {
            console.error(`User with email ${email} not found.`);
            process.exit(1);
        }

        user.role = 'admin';
        await user.save();

        console.log(`Successfully promoted ${email} to 'admin'!`);
    } catch (err) {
        console.error("Error:", err.message);
    } finally {
        await mongoose.disconnect();
    }
}

run();
