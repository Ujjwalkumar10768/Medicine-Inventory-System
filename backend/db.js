const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const dbType = process.env.DB_TYPE || 'sqlite';
let mysqlPool = null;
let sqliteDb = null;

// Initialize Database Connection
function initDatabase() {
  if (dbType === 'mysql') {
    const mysql = require('mysql2/promise');
    mysqlPool = mysql.createPool({
      host: process.env.DB_HOST || 'localhost',
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      database: process.env.DB_NAME || 'medicine_inventory',
      port: parseInt(process.env.DB_PORT || '3306', 10),
      waitForConnections: true,
      connectionLimit: 10,
      queueLimit: 0
    });
    console.log('Database: Connected to MySQL Pool');
  } else {
    // SQLite
    const sqlite3 = require('sqlite3').verbose();
    const dbPath = path.join(__dirname, 'med_inventory.db');
    sqliteDb = new sqlite3.Database(dbPath);
    // Enable Foreign Keys
    sqliteDb.run('PRAGMA foreign_keys = ON;', (err) => {
      if (err) console.error('Error enabling PRAGMA foreign_keys:', err);
    });
    console.log(`Database: Connected to SQLite at ${dbPath}`);
  }
}

// Unified Query Function
function query(sql, params = []) {
  if (dbType === 'mysql') {
    return mysqlPool.execute(sql, params).then(([results]) => {
      if (Array.isArray(results)) {
        return results;
      } else {
        return {
          insertId: results.insertId,
          affectedRows: results.affectedRows
        };
      }
    });
  } else {
    return new Promise((resolve, reject) => {
      const lowerSql = sql.trim().toLowerCase();
      // Heuristic to decide between .all and .run in SQLite
      const isSelect = lowerSql.startsWith('select') || 
                       lowerSql.startsWith('pragma') || 
                       lowerSql.startsWith('show') || 
                       lowerSql.startsWith('explain');
      if (isSelect) {
        sqliteDb.all(sql, params, (err, rows) => {
          if (err) reject(err);
          else resolve(rows);
        });
      } else {
        sqliteDb.run(sql, params, function (err) {
          if (err) reject(err);
          else {
            resolve({
              insertId: this.lastID,
              affectedRows: this.changes
            });
          }
        });
      }
    });
  }
}

// Table Definition Lists
const schemas = {
  mysql: [
    `CREATE TABLE IF NOT EXISTS users (
      UserID INT AUTO_INCREMENT PRIMARY KEY,
      Name VARCHAR(100) NOT NULL,
      Role VARCHAR(50) NOT NULL,
      Username VARCHAR(50) NOT NULL UNIQUE,
      Password VARCHAR(255) NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS medicines (
      MedID INT AUTO_INCREMENT PRIMARY KEY,
      MedName VARCHAR(100) NOT NULL,
      Category VARCHAR(50) NOT NULL,
      Unit VARCHAR(50) NOT NULL,
      ReorderLevel INT NOT NULL DEFAULT 10,
      Price DECIMAL(10,2) NOT NULL DEFAULT 0.00
    )`,
    `CREATE TABLE IF NOT EXISTS stock (
      StockID INT AUTO_INCREMENT PRIMARY KEY,
      BatchNo VARCHAR(50) NOT NULL,
      Quantity INT NOT NULL DEFAULT 0,
      ManufactureDate DATE NOT NULL,
      ExpiryDate DATE NOT NULL,
      Location VARCHAR(100) NOT NULL,
      MedID INT NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS suppliers (
      SuppID INT AUTO_INCREMENT PRIMARY KEY,
      SuppName VARCHAR(100) NOT NULL,
      ContactPerson VARCHAR(100) NOT NULL,
      Phone VARCHAR(20) NOT NULL,
      Email VARCHAR(100) NOT NULL,
      Address TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS purchase_orders (
      OrderID INT AUTO_INCREMENT PRIMARY KEY,
      OrderDate DATE NOT NULL,
      Status VARCHAR(50) NOT NULL DEFAULT 'Pending',
      Quantity INT NOT NULL,
      MedID INT NOT NULL,
      SuppID INT NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE,
      FOREIGN KEY (SuppID) REFERENCES suppliers(SuppID) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS dispensing (
      DispID INT AUTO_INCREMENT PRIMARY KEY,
      Quantity INT NOT NULL,
      Date DATE NOT NULL,
      PatientID VARCHAR(50) NOT NULL,
      MedID INT NOT NULL,
      UserID INT NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE,
      FOREIGN KEY (UserID) REFERENCES users(UserID) ON DELETE CASCADE
    )`
  ],
  sqlite: [
    `CREATE TABLE IF NOT EXISTS users (
      UserID INTEGER PRIMARY KEY AUTOINCREMENT,
      Name TEXT NOT NULL,
      Role TEXT NOT NULL,
      Username TEXT NOT NULL UNIQUE,
      Password TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS medicines (
      MedID INTEGER PRIMARY KEY AUTOINCREMENT,
      MedName TEXT NOT NULL,
      Category TEXT NOT NULL,
      Unit TEXT NOT NULL,
      ReorderLevel INTEGER NOT NULL DEFAULT 10,
      Price REAL NOT NULL DEFAULT 0.00
    )`,
    `CREATE TABLE IF NOT EXISTS stock (
      StockID INTEGER PRIMARY KEY AUTOINCREMENT,
      BatchNo TEXT NOT NULL,
      Quantity INTEGER NOT NULL DEFAULT 0,
      ManufactureDate TEXT NOT NULL,
      ExpiryDate TEXT NOT NULL,
      Location TEXT NOT NULL,
      MedID INTEGER NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS suppliers (
      SuppID INTEGER PRIMARY KEY AUTOINCREMENT,
      SuppName TEXT NOT NULL,
      ContactPerson TEXT NOT NULL,
      Phone TEXT NOT NULL,
      Email TEXT NOT NULL,
      Address TEXT NOT NULL
    )`,
    `CREATE TABLE IF NOT EXISTS purchase_orders (
      OrderID INTEGER PRIMARY KEY AUTOINCREMENT,
      OrderDate TEXT NOT NULL,
      Status TEXT NOT NULL DEFAULT 'Pending',
      Quantity INTEGER NOT NULL,
      MedID INTEGER NOT NULL,
      SuppID INTEGER NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE,
      FOREIGN KEY (SuppID) REFERENCES suppliers(SuppID) ON DELETE CASCADE
    )`,
    `CREATE TABLE IF NOT EXISTS dispensing (
      DispID INTEGER PRIMARY KEY AUTOINCREMENT,
      Quantity INTEGER NOT NULL,
      Date TEXT NOT NULL,
      PatientID TEXT NOT NULL,
      MedID INTEGER NOT NULL,
      UserID INTEGER NOT NULL,
      FOREIGN KEY (MedID) REFERENCES medicines(MedID) ON DELETE CASCADE,
      FOREIGN KEY (UserID) REFERENCES users(UserID) ON DELETE CASCADE
    )`
  ]
};

// Seed initial database tables and dummy data
async function setupDatabase() {
  initDatabase();

  const queriesList = schemas[dbType];
  for (const q of queriesList) {
    await query(q);
  }

  // Seed Users if empty
  const users = await query('SELECT * FROM users LIMIT 1');
  if (users.length === 0) {
    console.log('Database: Seeding initial users...');
    const adminPass = await bcrypt.hash('admin123', 10);
    const pharmacistPass = await bcrypt.hash('pharm123', 10);
    const managerPass = await bcrypt.hash('mgr123', 10);

    await query('INSERT INTO users (Name, Role, Username, Password) VALUES (?, ?, ?, ?)', 
      ['System Administrator', 'Admin', 'admin', adminPass]);
    await query('INSERT INTO users (Name, Role, Username, Password) VALUES (?, ?, ?, ?)', 
      ['Jane Doe (Pharmacist)', 'Pharmacist', 'pharmacist', pharmacistPass]);
    await query('INSERT INTO users (Name, Role, Username, Password) VALUES (?, ?, ?, ?)', 
      ['John Smith (Inventory Manager)', 'Inventory Manager', 'manager', managerPass]);
  }

  // Seed Suppliers if empty
  const suppliers = await query('SELECT * FROM suppliers LIMIT 1');
  if (suppliers.length === 0) {
    console.log('Database: Seeding initial suppliers...');
    await query(`INSERT INTO suppliers (SuppName, ContactPerson, Phone, Email, Address) VALUES 
      ('Medix Pharma Corp', 'Alice Johnson', '+1-555-0199', 'orders@medixpharma.com', '102 Industrial Way, Sector 4, BioCity'),
      ('Apex Medical Supplies', 'Robert Lee', '+1-555-0142', 'sales@apexmed.com', '78 Health Blvd, Suite 200, PharmaCity'),
      ('Global Care Distributors', 'Sarah Connor', '+1-555-0177', 'logistics@globalcare.com', '44 Horizon Road, Warehouse 3B, TradePort')`);
  }

  // Seed Medicines if empty
  const medicines = await query('SELECT * FROM medicines LIMIT 1');
  if (medicines.length === 0) {
    console.log('Database: Seeding initial medicines...');
    await query(`INSERT INTO medicines (MedName, Category, Unit, ReorderLevel, Price) VALUES 
      ('Paracetamol 500mg', 'Tablets', 'Box', 20, 4.50),
      ('Amoxicillin 250mg', 'Capsules', 'Box', 15, 12.00),
      ('Ibuprofen 400mg', 'Tablets', 'Strip', 25, 3.20),
      ('Lisinopril 10mg', 'Tablets', 'Box', 10, 15.50),
      ('Metformin 850mg', 'Tablets', 'Box', 30, 8.90),
      ('Atorvastatin 20mg', 'Tablets', 'Box', 12, 18.00),
      ('Insulin Glargine 100 U/ml', 'Injections', 'Vial', 5, 45.00),
      ('Cough Syrup (Guaifenesin)', 'Syrups', 'Bottle', 8, 6.75)`);
  }

  // Seed Stock if empty
  const stock = await query('SELECT * FROM stock LIMIT 1');
  if (stock.length === 0) {
    console.log('Database: Seeding initial stock...');
    const meds = await query('SELECT MedID, MedName FROM medicines');
    const medMap = {};
    meds.forEach(m => { medMap[m.MedName] = m.MedID; });

    const today = new Date();
    const formatDate = (date) => date.toISOString().split('T')[0];

    const mfg1 = new Date(); mfg1.setMonth(today.getMonth() - 6);
    const exp1 = new Date(); exp1.setMonth(today.getMonth() + 18);
    
    const mfg2 = new Date(); mfg2.setMonth(today.getMonth() - 2);
    const exp2 = new Date(); exp2.setMonth(today.getMonth() + 10);

    const mfgCritical = new Date(); mfgCritical.setMonth(today.getMonth() - 11);
    const expCritical = new Date(); expCritical.setMonth(today.getMonth() + 1); // Expiring next month!

    // Stock for Paracetamol (MedID 1)
    if (medMap['Paracetamol 500mg']) {
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('PARA-2026A', 50, ?, ?, 'Shelf A1', ?)`, [formatDate(mfg1), formatDate(exp1), medMap['Paracetamol 500mg']]);
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('PARA-2026B', 15, ?, ?, 'Shelf A2', ?)`, [formatDate(mfg2), formatDate(expCritical), medMap['Paracetamol 500mg']]); // Low shelf life
    }

    // Stock for Amoxicillin (MedID 2)
    if (medMap['Amoxicillin 250mg']) {
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('AMOX-091B', 8, ?, ?, 'Shelf C3', ?)`, [formatDate(mfg1), formatDate(exp2), medMap['Amoxicillin 250mg']]); // Low Stock (Reorder level = 15)
    }

    // Stock for Ibuprofen (MedID 3)
    if (medMap['Ibuprofen 400mg']) {
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('IBU-9902A', 100, ?, ?, 'Shelf B1', ?)`, [formatDate(mfg1), formatDate(exp1), medMap['Ibuprofen 400mg']]);
    }

    // Stock for Insulin (MedID 7)
    if (medMap['Insulin Glargine 100 U/ml']) {
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('INS-V889', 2, ?, ?, 'Cold Room Fridge 1', ?)`, [formatDate(mfg2), formatDate(exp1), medMap['Insulin Glargine 100 U/ml']]); // Low stock!
    }

    // Stock for Metformin (MedID 5)
    if (medMap['Metformin 850mg']) {
      await query(`INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES 
        ('MET-4410', 40, ?, ?, 'Shelf D2', ?)`, [formatDate(mfg1), formatDate(exp1), medMap['Metformin 850mg']]);
    }
  }

  // Seed Purchase Orders if empty
  const orders = await query('SELECT * FROM purchase_orders LIMIT 1');
  if (orders.length === 0) {
    console.log('Database: Seeding initial purchase orders...');
    const meds = await query('SELECT MedID, MedName FROM medicines');
    const sups = await query('SELECT SuppID, SuppName FROM suppliers');

    const medMap = {}; meds.forEach(m => { medMap[m.MedName] = m.MedID; });
    const supMap = {}; sups.forEach(s => { supMap[s.SuppName] = s.SuppID; });

    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];

    if (medMap['Amoxicillin 250mg'] && supMap['Medix Pharma Corp']) {
      await query(`INSERT INTO purchase_orders (OrderDate, Status, Quantity, MedID, SuppID) VALUES 
        (?, 'Pending', 50, ?, ?)`, [dateStr, medMap['Amoxicillin 250mg'], supMap['Medix Pharma Corp']]);
    }
    if (medMap['Insulin Glargine 100 U/ml'] && supMap['Apex Medical Supplies']) {
      await query(`INSERT INTO purchase_orders (OrderDate, Status, Quantity, MedID, SuppID) VALUES 
        (?, 'Received', 10, ?, ?)`, [dateStr, medMap['Insulin Glargine 100 U/ml'], supMap['Apex Medical Supplies']]);
    }
  }

  // Seed Dispensing history if empty
  const dispensing = await query('SELECT * FROM dispensing LIMIT 1');
  if (dispensing.length === 0) {
    console.log('Database: Seeding initial dispensing...');
    const meds = await query('SELECT MedID, MedName FROM medicines');
    const usersList = await query('SELECT UserID, Role FROM users');
    
    const medMap = {}; meds.forEach(m => { medMap[m.MedName] = m.MedID; });
    const pharmacistUser = usersList.find(u => u.Role === 'Pharmacist') || usersList[0];

    const today = new Date();
    const dateStr = today.toISOString().split('T')[0];

    if (medMap['Paracetamol 500mg'] && pharmacistUser) {
      await query(`INSERT INTO dispensing (Quantity, Date, PatientID, MedID, UserID) VALUES 
        (5, ?, 'P-10045', ?, ?),
        (2, ?, 'P-10992', ?, ?)`, [dateStr, medMap['Paracetamol 500mg'], pharmacistUser.UserID, dateStr, medMap['Paracetamol 500mg'], pharmacistUser.UserID]);
    }
  }

  console.log('Database: Setup & Seeding Completed successfully!');
}

module.exports = {
  query,
  setupDatabase,
  dbType
};
