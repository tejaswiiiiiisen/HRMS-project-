const dns = require('dns');
dns.setServers(['8.8.8.8', '1.1.1.1']);
const mongoose = require('mongoose');
require('dotenv').config();

async function createIndexes() {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('Connected to MongoDB for index optimization');

    const indexDefinitions = [
        {
            collection: 'users',
            indexes: [
                { organizationId: 1, role: 1 },
                { organizationId: 1, isActive: 1 },
                { email: 1 },
                { employeeId: 1 },
                { 'profile.employment.department': 1 }
            ]
        },
        {
            collection: 'attendances',
            indexes: [
                { organizationId: 1, date: -1 },
                { userId: 1, date: -1 },
                { date: 1 }
            ]
        },
        {
            collection: 'leaves',
            indexes: [
                { organizationId: 1, status: 1 },
                { userId: 1, status: 1 },
                { startDate: -1 }
            ]
        },
        {
            collection: 'tasks',
            indexes: [
                { organizationId: 1, status: 1 },
                { assignedTo: 1 },
                { project: 1 }
            ]
        },
        {
            collection: 'projects',
            indexes: [
                { organizationId: 1, status: 1 }
            ]
        },
        {
            collection: 'payrollrecords',
            indexes: [
                { organizationId: 1, month: 1, year: 1 },
                { employeeId: 1 }
            ]
        },
        {
            collection: 'notifications',
            indexes: [
                { userId: 1, isRead: 1, createdAt: -1 }
            ]
        },
        {
            collection: 'companysettings',
            indexes: [
                { organizationId: 1 }
            ]
        },
        {
            collection: 'departments',
            indexes: [
                { organizationId: 1 }
            ]
        },
        {
            collection: 'designations',
            indexes: [
                { organizationId: 1 }
            ]
        },
        {
            collection: 'holidays',
            indexes: [
                { organizationId: 1, date: 1 }
            ]
        },
        {
            collection: 'shifts',
            indexes: [
                { organizationId: 1 }
            ]
        },
        {
            collection: 'notices',
            indexes: [
                { organizationId: 1, createdAt: -1 }
            ]
        },
        {
            collection: 'assets',
            indexes: [
                { organizationId: 1, status: 1 }
            ]
        }
    ];

    for (const item of indexDefinitions) {
        try {
            const col = mongoose.connection.collection(item.collection);
            for (const idx of item.indexes) {
                await col.createIndex(idx, { background: true });
            }
            console.log(`Created indexes for ${item.collection}`);
        } catch (err) {
            console.warn(`Note on ${item.collection}:`, err.message);
        }
    }

    await mongoose.disconnect();
    console.log('Index creation complete!');
}

createIndexes().catch(console.error);
