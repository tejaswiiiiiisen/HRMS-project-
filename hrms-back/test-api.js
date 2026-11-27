const axios = require('axios');
const mongoose = require('mongoose');
const User = require('./models/User');
require('./models/CompanySettings'); // pre-register to avoid the warning
require('dotenv').config();

async function run() {
    try {
        await mongoose.connect(process.env.MONGO_URI);
        
        // 1. Create a dummy admin user directly in DB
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
            organizationId: new mongoose.Types.ObjectId(), // fake org
            hasLoggedIn: true
        });

        // 2. Login via API
        const loginRes = await axios.post('http://localhost:4000/api/auth/login', {
            email: adminEmail,
            password: adminPassword
        });
        
        const token = loginRes.data.accessToken;
        
        // 3. Make the API request to create employee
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
            headers: {
                Authorization: `Bearer ${token}`
            }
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
