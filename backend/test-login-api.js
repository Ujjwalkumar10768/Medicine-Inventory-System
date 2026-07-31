const http = require('http');

const usersToTest = [
  { username: 'admin', password: 'admin123' },
  { username: 'pharmacist', password: 'pharm123' },
  { username: 'manager', password: 'mgr123' },
  { username: 'Admin', password: 'admin123' }, // Case insensitivity test
  { username: 'Pharmacist', password: 'pharm123' }, // Case insensitivity test
  { username: 'MANAGER', password: 'mgr123' } // Case insensitivity test
];

function testLogin(username, password) {
  return new Promise((resolve) => {
    const data = JSON.stringify({ username, password });
    
    const req = http.request({
      hostname: 'localhost',
      port: 5000,
      path: '/api/auth/login',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': data.length
      }
    }, (res) => {
      let body = '';
      res.on('data', (chunk) => body += chunk);
      res.on('end', () => {
        resolve({
          statusCode: res.statusCode,
          body: JSON.parse(body)
        });
      });
    });

    req.on('error', (err) => {
      resolve({
        statusCode: 0,
        error: err.message
      });
    });

    req.write(data);
    req.end();
  });
}

async function runTests() {
  console.log('Testing authentication API endpoints on http://localhost:5000...');
  
  for (const u of usersToTest) {
    const res = await testLogin(u.username, u.password);
    if (res.statusCode === 200) {
      console.log(` - Login for "${u.username}" with "${u.password}": SUCCESS (Token received)`);
    } else if (res.statusCode === 0) {
      console.log(` - Login for "${u.username}": FAILED (Could not connect to server: ${res.error})`);
    } else {
      console.log(` - Login for "${u.username}": FAILED (Status: ${res.statusCode}, Message: ${res.body.message})`);
    }
  }
}

runTests();
