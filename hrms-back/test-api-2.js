const axios = require('axios');
const mongoose = require('mongoose');
const User = require('./models/User');
const Company = require('./models/Company');
const Customer = require('./models/Customer');
require('./models/CompanySettings');
require('dotenv').config();

async function run() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        
        // 1. Create a Customer and Company
        const orgId = new mongoose.Types.ObjectId();
        await Customer.create({ 
            _id: orgId, 
            name: 'Temp Customer', 
            companyName: 'Temp Company',
            password: 'password123',
            email: 'temp_customer@example.com', 
            subscriptionPlan: 'Enterprise' 
        });
        await Company.create({ _id: orgId, organizationId: orgId, companyName: 'Temp Company' });

        // 2. Create Admin
        const adminEmail = 'testadmin_temp@example.com';
        const adminPassword = 'password123';
        await User.deleteOne({ email: adminEmail });
        const admin = await User.create({
            name: 'Temp Admin',
            email: adminEmail,
            password: adminPassword,
            role: 'admin',
            gender: 'Male',
            employeeId: 'TEMP-ADMIN-01',
            organizationId: orgId,
            hasLoggedIn: true
        });

        // 3. Login
        const loginRes = await axios.post('http://localhost:4000/api/auth/login', {
            email: adminEmail,
            password: adminPassword
        });
        const token = loginRes.data.accessToken;
        
        // 4. Create Employee
        const createRes = await axios.post('http://localhost:4000/api/employees', {
            name: 'Test Employee',
            email: 'testemployee_temp@example.com',
            gender: 'Male',
            password: 'password123',
            employeeId: 'TEMP-EMP-01',
            role: 'employee',
            profile: {
                personal: { phone: '+12345678901' },
                employment: { department: 'Engineering', joiningDate: '2023-01-01', batchNo: '' }
            }
        }, {
            headers: { Authorization: `Bearer ${token}` }
        });
        console.log("Create response:", createRes.status, createRes.data);
    } catch (err) {
        if (err.response) {
            console.error("API Error Response Data:", err.response.data);
            console.error("API Error Status:", err.response.status);
        } else {
            console.error("Other Error:", err);
        }
    } finally {
        process.exit(0);
    }
}
run();
