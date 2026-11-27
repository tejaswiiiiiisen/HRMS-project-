// scripts/activate-subscription.js
const mongoose = require('mongoose');
require('dotenv').config();

// Load the Customer model
const Customer = require('../models/Customer');

async function activate() {
    if (!process.env.MONGO_URI) {
        console.error('❌ Error: MONGO_URI is not defined in your .env file.');
        process.exit(1);
    }

    console.log('Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected successfully!');

    // Set expiry date to 10 years in the future
    const tenYearsFromNow = new Date();
    tenYearsFromNow.setFullYear(tenYearsFromNow.getFullYear() + 10);

    const result = await Customer.updateMany({}, {
        $set: {
            subscriptionStatus: 'Active',
            expiryDate: tenYearsFromNow,
            isFreeTrial: false,
            trialExpiryDate: null
        }
    });

    console.log(`\n✅ Success: Updated ${result.modifiedCount} workspace(s) to 'Active' status (valid until ${tenYearsFromNow.toDateString()}).`);
    process.exit(0);
}

activate().catch(err => {
    console.error('❌ Error executing activation script:', err);
    process.exit(1);
});
