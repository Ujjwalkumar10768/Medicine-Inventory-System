const db = require('./db');
const bcrypt = require('bcryptjs');

async function resetPasswords() {
  await db.setupDatabase();
  console.log('Resetting and verifying passwords for seeded accounts...');

  const adminPass = await bcrypt.hash('admin123', 10);
  const pharmacistPass = await bcrypt.hash('pharm123', 10);
  const managerPass = await bcrypt.hash('mgr123', 10);

  // Update
  await db.query('UPDATE users SET Password = ? WHERE Username = ?', [adminPass, 'admin']);
  await db.query('UPDATE users SET Password = ? WHERE Username = ?', [pharmacistPass, 'pharmacist']);
  await db.query('UPDATE users SET Password = ? WHERE Username = ?', [managerPass, 'manager']);

  console.log('Passwords updated in database.');

  // Verify
  const users = await db.query('SELECT * FROM users');
  for (const user of users) {
    let expectedPass = '';
    if (user.Username === 'admin') expectedPass = 'admin123';
    else if (user.Username === 'pharmacist') expectedPass = 'pharm123';
    else if (user.Username === 'manager') expectedPass = 'mgr123';

    if (expectedPass) {
      const isMatch = await bcrypt.compare(expectedPass, user.Password);
      console.log(`User: ${user.Username} (${user.Role}) -> Match: ${isMatch ? 'SUCCESS' : 'FAILED'}`);
    }
  }

  process.exit(0);
}

resetPasswords().catch(err => {
  console.error(err);
  process.exit(1);
});
