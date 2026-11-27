const http = require('http');

const options = {
  hostname: 'localhost',
  port: 4000,
  path: '/api/employees',
  method: 'POST',
  headers: {
    'Content-Type': 'application/json'
  }
};

const req = http.request(options, (res) => {
  let data = '';
  res.on('data', (chunk) => {
    data += chunk;
  });
  res.on('end', () => {
    console.log('STATUS:', res.statusCode);
    console.log('BODY:', data);
  });
});

req.on('error', (e) => {
  console.error(`problem with request: ${e.message}`);
});

req.write(JSON.stringify({
  name: 'Test User',
  email: 'test@example.com',
  gender: 'Male',
  role: 'employee',
  profile: {
    personal: { phone: '1234567890' },
    employment: { department: 'Engineering', joiningDate: '2023-01-01', batchNo: '' }
  }
}));
req.end();
