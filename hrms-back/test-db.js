const mongoose = require('mongoose');
const User = require('./models/User');
require('dotenv').config();

async function test() {
  await mongoose.connect(process.env.MONGO_URI);
  console.log("Connected to MongoDB");

  const req = {
    body: {
      name: 'Test User',
      email: 'test@example.com',
      gender: 'Male',
      role: 'employee',
      profile: {
        personal: { phone: '1234567890' },
        employment: { department: 'Engineering', joiningDate: '2023-01-01', batchNo: '' }
      }
    }
  };

  if (!req.body.profile) req.body.profile = {};
  if (!req.body.profile.employment) req.body.profile.employment = {};
  
  if (req.body.profile.employment.batchNo) {
      console.log("Checking batchNo", req.body.profile.employment.batchNo);
  } else {
      let isUnique = false;
      let generatedBatchNo = '';
      while (!isUnique) {
          generatedBatchNo = 'BATCH-' + Math.floor(100000 + Math.random() * 900000);
          console.log("Checking generatedBatchNo", generatedBatchNo);
          const existingBatch = await User.findOne({
              organizationId: req.body.organizationId,
              'profile.employment.batchNo': generatedBatchNo
          });
          if (!existingBatch) isUnique = true;
      }
      req.body.profile.employment.batchNo = generatedBatchNo;
  }

  console.log("BatchNo set to:", req.body.profile.employment.batchNo);
  try {
      const user = await User.create(req.body);
      console.log("User created", user._id);
  } catch (err) {
      console.error("Error creating user:", err);
  }

  process.exit(0);
}
test();
