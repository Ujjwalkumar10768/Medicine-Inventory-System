const db = require('./db');

async function testDatabase() {
  console.log('Starting Database Adapter Test...');
  console.log(`Configured Database Type: ${db.dbType}`);

  try {
    // 1. Initialize & Seed database
    console.log('Initializing and Seeding tables...');
    await db.setupDatabase();

    // 2. Query Users
    console.log('Testing User Retrieval...');
    const users = await db.query('SELECT UserID, Name, Role, Username FROM users');
    console.log(`Successfully retrieved ${users.length} seeded users:`);
    users.forEach(u => console.log(` - [${u.Role}] USR-${u.UserID}: ${u.Name} (${u.Username})`));

    // 3. Query Medicines
    console.log('Testing Medicines Retrieval...');
    const medicines = await db.query('SELECT MedID, MedName, Category, Price FROM medicines');
    console.log(`Successfully retrieved ${medicines.length} seeded medicines.`);
    medicines.forEach(m => console.log(` - MED-${m.MedID}: ${m.MedName} - $${m.Price}`));

    // 4. Query Stock
    console.log('Testing Stock Status...');
    const stock = await db.query(`
      SELECT s.StockID, s.BatchNo, s.Quantity, m.MedName, s.ExpiryDate 
      FROM stock s 
      JOIN medicines m ON s.MedID = m.MedID`);
    console.log(`Successfully retrieved ${stock.length} stocked batches:`);
    stock.forEach(s => console.log(` - Batch ${s.BatchNo}: ${s.Quantity} units of ${s.MedName} (Expires: ${s.ExpiryDate})`));

    console.log('\n=========================================');
    console.log('DATABASE DIAGNOSTICS: SUCCESSFUL');
    console.log('The database adapter is ready for Express routing.');
    console.log('=========================================');

    // Close SQLite database cleanly if running SQLite
    if (db.dbType === 'sqlite') {
      // Small timeout to allow queries to settle, then exit
      setTimeout(() => {
        process.exit(0);
      }, 500);
    } else {
      process.exit(0);
    }
  } catch (err) {
    console.error('\nDATABASE TEST ERROR:', err);
    process.exit(1);
  }
}

testDatabase();
