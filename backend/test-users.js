const db = require('./db');
const bcrypt = require('bcryptjs');

async function testUsers() {
  await db.setupDatabase();
  console.log('Testing seeded users password matching...');

  const users = await db.query('SELECT * FROM users');
  for (const user of users) {
    let expectedPass = '';
    if (user.Username === 'admin') expectedPass = 'admin123';
    else if (user.Username === 'pharmacist') expectedPass = 'pharm123';
    else if (user.Username === 'manager') expectedPass = 'mgr123';

    if (expectedPass) {
      const isMatch = await bcrypt.compare(expectedPass, user.Password);
      console.log(`User: ${user.Username} (${user.Role})`);
      console.log(` - Password: "${expectedPass}"`);
      console.log(` - DB Hash: ${user.Password}`);
      console.log(` - BCrypt Match result: ${isMatch ? 'SUCCESS' : 'FAILED'}`);
    } else {
      console.log(`Custom User: ${user.Username} (${user.Role}) - No default expected password.`);
    }
  }
  process.exit(0);
}

testUsers().catch(err => {
  console.error(err);
  process.exit(1);
});
