const express = require('express');
const cors = require('cors');
const path = require('path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'super_secret_medicine_inventory_key_123';

app.use(cors());
app.use(express.json());

// Serve Frontend Static Files
const frontendPath = path.join(__dirname, '../frontend');
app.use(express.static(frontendPath));

// ==========================================
// AUTHENTICATION MIDDLEWARES
// ==========================================

function verifyToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader) {
    return res.status(401).json({ message: 'Access denied. No token provided.' });
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    return res.status(401).json({ message: 'Access denied. Invalid token format.' });
  }

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (ex) {
    res.status(400).json({ message: 'Invalid token.' });
  }
}

function checkRole(roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.Role)) {
      return res.status(403).json({ message: 'Access forbidden. Insufficient permissions.' });
    }
    next();
  };
}

// ==========================================
// AUTHENTICATION ENDPOINTS
// ==========================================

// Login
app.post('/api/auth/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) {
    return res.status(400).json({ message: 'Username and password are required.' });
  }

  try {
    const users = await db.query('SELECT * FROM users WHERE LOWER(Username) = LOWER(?)', [username]);
    if (users.length === 0) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    const user = users[0];
    const validPassword = await bcrypt.compare(password, user.Password);
    if (!validPassword) {
      return res.status(400).json({ message: 'Invalid username or password.' });
    }

    const token = jwt.sign(
      { UserID: user.UserID, Name: user.Name, Role: user.Role, Username: user.Username },
      JWT_SECRET,
      { expiresIn: '8h' }
    );

    res.json({
      token,
      user: {
        UserID: user.UserID,
        Name: user.Name,
        Role: user.Role,
        Username: user.Username
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during login.' });
  }
});

// Profile
app.get('/api/auth/profile', verifyToken, async (req, res) => {
  try {
    const users = await db.query('SELECT UserID, Name, Role, Username FROM users WHERE UserID = ?', [req.user.UserID]);
    if (users.length === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json(users[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error fetching profile.' });
  }
});


// ==========================================
// MEDICINES ENDPOINTS (CRUD)
// ==========================================

// Get All Medicines (with search, filter, pagination)
app.get('/api/medicines', verifyToken, async (req, res) => {
  const search = req.query.search || '';
  const category = req.query.category || '';
  const limit = parseInt(req.query.limit || '10', 10);
  const page = parseInt(req.query.page || '1', 10);
  const offset = (page - 1) * limit;

  try {
    let sql = 'SELECT * FROM medicines WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND MedName LIKE ?';
      params.push(`%${search}%`);
    }

    if (category) {
      sql += ' AND Category = ?';
      params.push(category);
    }

    // Get Total Count
    const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as count');
    const countResult = await db.query(countSql, params);
    const total = countResult[0].count;

    // Get Paginated Data
    sql += ' ORDER BY MedID DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const rows = await db.query(sql, params);

    // Fetch stock summary for each medicine to display current stock level in table
    for (let row of rows) {
      const stockResult = await db.query('SELECT SUM(Quantity) as totalStock FROM stock WHERE MedID = ?', [row.MedID]);
      row.TotalStock = stockResult[0].totalStock || 0;
    }

    res.json({
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving medicines.' });
  }
});

// Create Medicine
app.post('/api/medicines', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { MedName, Category, Unit, ReorderLevel, Price } = req.body;
  if (!MedName || !Category || !Unit || Price === undefined) {
    return res.status(400).json({ message: 'Required fields missing: MedName, Category, Unit, Price.' });
  }

  try {
    const result = await db.query(
      'INSERT INTO medicines (MedName, Category, Unit, ReorderLevel, Price) VALUES (?, ?, ?, ?, ?)',
      [MedName, Category, Unit, ReorderLevel || 10, Price]
    );
    res.status(201).json({ message: 'Medicine created successfully.', id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating medicine.' });
  }
});

// Update Medicine
app.put('/api/medicines/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  const { MedName, Category, Unit, ReorderLevel, Price } = req.body;

  if (!MedName || !Category || !Unit || Price === undefined) {
    return res.status(400).json({ message: 'Required fields missing: MedName, Category, Unit, Price.' });
  }

  try {
    const result = await db.query(
      'UPDATE medicines SET MedName = ?, Category = ?, Unit = ?, ReorderLevel = ?, Price = ? WHERE MedID = ?',
      [MedName, Category, Unit, ReorderLevel, Price, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Medicine not found.' });
    }
    res.json({ message: 'Medicine updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating medicine.' });
  }
});

// Delete Medicine
app.delete('/api/medicines/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM medicines WHERE MedID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Medicine not found.' });
    }
    res.json({ message: 'Medicine deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting medicine.' });
  }
});


// ==========================================
// STOCK ENDPOINTS (CRUD)
// ==========================================

// Get All Stocks (with joins and filter)
app.get('/api/stock', verifyToken, async (req, res) => {
  const search = req.query.search || '';
  const location = req.query.location || '';
  const limit = parseInt(req.query.limit || '10', 10);
  const page = parseInt(req.query.page || '1', 10);
  const offset = (page - 1) * limit;

  try {
    let sql = `
      SELECT s.*, m.MedName, m.Category, m.Unit 
      FROM stock s 
      JOIN medicines m ON s.MedID = m.MedID 
      WHERE 1=1`;
    const params = [];

    if (search) {
      sql += ' AND (m.MedName LIKE ? OR s.BatchNo LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    if (location) {
      sql += ' AND s.Location = ?';
      params.push(location);
    }

    // Count
    const countSql = `
      SELECT COUNT(*) as count 
      FROM stock s 
      JOIN medicines m ON s.MedID = m.MedID 
      WHERE 1=1 ${search ? 'AND (m.MedName LIKE ? OR s.BatchNo LIKE ?)' : ''} ${location ? 'AND s.Location = ?' : ''}`;
    
    const countResult = await db.query(countSql, params);
    const total = countResult[0].count;

    // Paginated
    sql += ' ORDER BY s.ExpiryDate ASC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const rows = await db.query(sql, params);

    res.json({
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving stock.' });
  }
});

// Create Stock
app.post('/api/stock', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID } = req.body;
  if (!BatchNo || Quantity === undefined || !ManufactureDate || !ExpiryDate || !Location || !MedID) {
    return res.status(400).json({ message: 'Required fields missing: BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID.' });
  }

  try {
    const result = await db.query(
      'INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES (?, ?, ?, ?, ?, ?)',
      [BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID]
    );
    res.status(201).json({ message: 'Stock batch added successfully.', id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error adding stock.' });
  }
});

// Update Stock (includes direct stock adjustment)
app.put('/api/stock/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  const { BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID } = req.body;

  if (!BatchNo || Quantity === undefined || !ManufactureDate || !ExpiryDate || !Location || !MedID) {
    return res.status(400).json({ message: 'Required fields missing.' });
  }

  try {
    const result = await db.query(
      'UPDATE stock SET BatchNo = ?, Quantity = ?, ManufactureDate = ?, ExpiryDate = ?, Location = ?, MedID = ? WHERE StockID = ?',
      [BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Stock record not found.' });
    }
    res.json({ message: 'Stock record updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating stock.' });
  }
});

// Delete Stock
app.delete('/api/stock/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM stock WHERE StockID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Stock record not found.' });
    }
    res.json({ message: 'Stock record deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting stock.' });
  }
});


// ==========================================
// SUPPLIERS ENDPOINTS (CRUD)
// ==========================================

// Get All Suppliers
app.get('/api/suppliers', verifyToken, async (req, res) => {
  const search = req.query.search || '';
  const limit = parseInt(req.query.limit || '10', 10);
  const page = parseInt(req.query.page || '1', 10);
  const offset = (page - 1) * limit;

  try {
    let sql = 'SELECT * FROM suppliers WHERE 1=1';
    const params = [];

    if (search) {
      sql += ' AND (SuppName LIKE ? OR ContactPerson LIKE ? OR Email LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as count');
    const countResult = await db.query(countSql, params);
    const total = countResult[0].count;

    sql += ' ORDER BY SuppID DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const rows = await db.query(sql, params);

    res.json({
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving suppliers.' });
  }
});

// Create Supplier
app.post('/api/suppliers', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { SuppName, ContactPerson, Phone, Email, Address } = req.body;
  if (!SuppName || !ContactPerson || !Phone || !Email || !Address) {
    return res.status(400).json({ message: 'Required fields missing: SuppName, ContactPerson, Phone, Email, Address.' });
  }

  try {
    const result = await db.query(
      'INSERT INTO suppliers (SuppName, ContactPerson, Phone, Email, Address) VALUES (?, ?, ?, ?, ?)',
      [SuppName, ContactPerson, Phone, Email, Address]
    );
    res.status(201).json({ message: 'Supplier created successfully.', id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating supplier.' });
  }
});

// Update Supplier
app.put('/api/suppliers/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  const { SuppName, ContactPerson, Phone, Email, Address } = req.body;

  if (!SuppName || !ContactPerson || !Phone || !Email || !Address) {
    return res.status(400).json({ message: 'Required fields missing.' });
  }

  try {
    const result = await db.query(
      'UPDATE suppliers SET SuppName = ?, ContactPerson = ?, Phone = ?, Email = ?, Address = ? WHERE SuppID = ?',
      [SuppName, ContactPerson, Phone, Email, Address, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }
    res.json({ message: 'Supplier updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating supplier.' });
  }
});

// Delete Supplier
app.delete('/api/suppliers/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM suppliers WHERE SuppID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Supplier not found.' });
    }
    res.json({ message: 'Supplier deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting supplier.' });
  }
});


// ==========================================
// PURCHASE ORDERS ENDPOINTS (CRUD)
// ==========================================

// Get All Purchase Orders
app.get('/api/purchase-orders', verifyToken, async (req, res) => {
  const status = req.query.status || '';
  const limit = parseInt(req.query.limit || '10', 10);
  const page = parseInt(req.query.page || '1', 10);
  const offset = (page - 1) * limit;

  try {
    let sql = `
      SELECT po.*, m.MedName, m.Unit, s.SuppName 
      FROM purchase_orders po
      JOIN medicines m ON po.MedID = m.MedID
      JOIN suppliers s ON po.SuppID = s.SuppID
      WHERE 1=1`;
    const params = [];

    if (status) {
      sql += ' AND po.Status = ?';
      params.push(status);
    }

    const countSql = `
      SELECT COUNT(*) as count 
      FROM purchase_orders po
      WHERE 1=1 ${status ? 'AND po.Status = ?' : ''}`;
    const countResult = await db.query(countSql, status ? [status] : []);
    const total = countResult[0].count;

    sql += ' ORDER BY po.OrderID DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const rows = await db.query(sql, params);

    res.json({
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving purchase orders.' });
  }
});

// Create Purchase Order
app.post('/api/purchase-orders', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { OrderDate, Status, Quantity, MedID, SuppID } = req.body;
  if (!OrderDate || Quantity === undefined || !MedID || !SuppID) {
    return res.status(400).json({ message: 'Required fields missing: OrderDate, Quantity, MedID, SuppID.' });
  }

  try {
    const result = await db.query(
      'INSERT INTO purchase_orders (OrderDate, Status, Quantity, MedID, SuppID) VALUES (?, ?, ?, ?, ?)',
      [OrderDate, Status || 'Pending', Quantity, MedID, SuppID]
    );
    res.status(201).json({ message: 'Purchase order created successfully.', id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating purchase order.' });
  }
});

// Update Purchase Order
app.put('/api/purchase-orders/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  const { OrderDate, Status, Quantity, MedID, SuppID } = req.body;

  if (!OrderDate || Quantity === undefined || !MedID || !SuppID) {
    return res.status(400).json({ message: 'Required fields missing.' });
  }

  try {
    const result = await db.query(
      'UPDATE purchase_orders SET OrderDate = ?, Status = ?, Quantity = ?, MedID = ?, SuppID = ? WHERE OrderID = ?',
      [OrderDate, Status, Quantity, MedID, SuppID, id]
    );

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Purchase order not found.' });
    }
    res.json({ message: 'Purchase order updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating purchase order.' });
  }
});

// Receive Purchase Order (Updates status & adds to Stock)
app.post('/api/purchase-orders/:id/receive', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;

  try {
    const orders = await db.query('SELECT * FROM purchase_orders WHERE OrderID = ?', [id]);
    if (orders.length === 0) {
      return res.status(404).json({ message: 'Purchase order not found.' });
    }

    const order = orders[0];
    if (order.Status === 'Received') {
      return res.status(400).json({ message: 'This purchase order has already been received.' });
    }

    // Update PO Status
    await db.query("UPDATE purchase_orders SET Status = 'Received' WHERE OrderID = ?", [id]);

    // Generate Stock Entry
    const today = new Date();
    const expiry = new Date();
    expiry.setFullYear(today.getFullYear() + 1); // Expiry 1 year from now

    const formatDate = (date) => date.toISOString().split('T')[0];
    const batchNo = `PO-REC-${id}-${today.getMonth() + 1}${today.getFullYear().toString().substring(2)}`;

    await db.query(
      'INSERT INTO stock (BatchNo, Quantity, ManufactureDate, ExpiryDate, Location, MedID) VALUES (?, ?, ?, ?, ?, ?)',
      [batchNo, order.Quantity, formatDate(today), formatDate(expiry), 'Stock Room A', order.MedID]
    );

    res.json({ message: 'Purchase order received and stock automatically created.', batchNo });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error receiving purchase order.' });
  }
});

// Delete Purchase Order
app.delete('/api/purchase-orders/:id', verifyToken, checkRole(['Admin', 'Inventory Manager']), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM purchase_orders WHERE OrderID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Purchase order not found.' });
    }
    res.json({ message: 'Purchase order deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting purchase order.' });
  }
});


// ==========================================
// DISPENSING ENDPOINTS (CRUD)
// ==========================================

// Get Dispensing History
app.get('/api/dispensing', verifyToken, async (req, res) => {
  const search = req.query.search || ''; // patient id or medicine name
  const limit = parseInt(req.query.limit || '10', 10);
  const page = parseInt(req.query.page || '1', 10);
  const offset = (page - 1) * limit;

  try {
    let sql = `
      SELECT d.*, m.MedName, m.Unit, u.Name as DispensedBy 
      FROM dispensing d
      JOIN medicines m ON d.MedID = m.MedID
      JOIN users u ON d.UserID = u.UserID
      WHERE 1=1`;
    const params = [];

    if (search) {
      sql += ' AND (d.PatientID LIKE ? OR m.MedName LIKE ?)';
      params.push(`%${search}%`, `%${search}%`);
    }

    const countSql = `
      SELECT COUNT(*) as count 
      FROM dispensing d
      JOIN medicines m ON d.MedID = m.MedID
      WHERE 1=1 ${search ? 'AND (d.PatientID LIKE ? OR m.MedName LIKE ?)' : ''}`;
    const countResult = await db.query(countSql, params);
    const total = countResult[0].count;

    sql += ' ORDER BY d.DispID DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);
    const rows = await db.query(sql, params);

    res.json({
      data: rows,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving dispensing history.' });
  }
});

// Dispense Medicine (Handles stock deduction based on FEFO)
app.post('/api/dispensing', verifyToken, checkRole(['Admin', 'Pharmacist']), async (req, res) => {
  const { MedID, Quantity, Date: DispDate, PatientID } = req.body;
  const qty = parseInt(Quantity, 10);

  if (!MedID || !qty || qty <= 0 || !DispDate || !PatientID) {
    return res.status(400).json({ message: 'Required fields missing or invalid quantity: MedID, Quantity, Date, PatientID.' });
  }

  try {
    // 1. Get all active, unexpired stock for this medicine, ordered by ExpiryDate ASC (FEFO)
    const todayStr = new Date().toISOString().split('T')[0];
    const stocks = await db.query(
      'SELECT * FROM stock WHERE MedID = ? AND Quantity > 0 AND ExpiryDate >= ? ORDER BY ExpiryDate ASC',
      [MedID, todayStr]
    );

    // 2. Sum the total available quantity
    const totalAvailable = stocks.reduce((sum, item) => sum + item.Quantity, 0);
    if (totalAvailable < qty) {
      return res.status(400).json({ 
        message: `Insufficient stock! Requested ${qty}, but only ${totalAvailable} units are available in unexpired batches.` 
      });
    }

    // 3. Deduct stock across batches (FEFO)
    let remainingToDeduct = qty;
    for (const stockItem of stocks) {
      if (remainingToDeduct <= 0) break;

      if (stockItem.Quantity <= remainingToDeduct) {
        remainingToDeduct -= stockItem.Quantity;
        // Batch empty, delete stock item
        await db.query('DELETE FROM stock WHERE StockID = ?', [stockItem.StockID]);
      } else {
        const newQty = stockItem.Quantity - remainingToDeduct;
        remainingToDeduct = 0;
        // Batch has leftovers, update stock item
        await db.query('UPDATE stock SET Quantity = ? WHERE StockID = ?', [newQty, stockItem.StockID]);
      }
    }

    // 4. Create the dispensing record
    const result = await db.query(
      'INSERT INTO dispensing (Quantity, Date, PatientID, MedID, UserID) VALUES (?, ?, ?, ?, ?)',
      [qty, DispDate, PatientID, MedID, req.user.UserID]
    );

    res.status(201).json({ 
      message: 'Medicine dispensed successfully. Stock deducted.', 
      id: result.insertId 
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error during dispensing.' });
  }
});

// Delete Dispensing Record (Optional CRUD, doesn't add stock back)
app.delete('/api/dispensing/:id', verifyToken, checkRole(['Admin']), async (req, res) => {
  const { id } = req.params;
  try {
    const result = await db.query('DELETE FROM dispensing WHERE DispID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'Dispensing record not found.' });
    }
    res.json({ message: 'Dispensing record deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting dispensing record.' });
  }
});


// ==========================================
// USERS ENDPOINTS (CRUD - Admin Only)
// ==========================================

// Get All Users
app.get('/api/users', verifyToken, checkRole(['Admin']), async (req, res) => {
  try {
    const rows = await db.query('SELECT UserID, Name, Role, Username FROM users ORDER BY UserID DESC');
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error retrieving users.' });
  }
});

// Create User
app.post('/api/users', verifyToken, checkRole(['Admin']), async (req, res) => {
  const { Name, Role, Username, Password } = req.body;
  if (!Name || !Role || !Username || !Password) {
    return res.status(400).json({ message: 'Required fields missing: Name, Role, Username, Password.' });
  }

  try {
    const existing = await db.query('SELECT * FROM users WHERE LOWER(Username) = LOWER(?)', [Username]);
    if (existing.length > 0) {
      return res.status(400).json({ message: 'Username is already taken.' });
    }

    const hashedPassword = await bcrypt.hash(Password, 10);
    const result = await db.query(
      'INSERT INTO users (Name, Role, Username, Password) VALUES (?, ?, ?, ?)',
      [Name, Role, Username, hashedPassword]
    );

    res.status(201).json({ message: 'User created successfully.', id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error creating user.' });
  }
});

// Update User
app.put('/api/users/:id', verifyToken, checkRole(['Admin']), async (req, res) => {
  const { id } = req.params;
  const { Name, Role, Username, Password } = req.body;

  if (!Name || !Role || !Username) {
    return res.status(400).json({ message: 'Required fields missing: Name, Role, Username.' });
  }

  try {
    // Check Username Conflict
    const conflicts = await db.query('SELECT * FROM users WHERE LOWER(Username) = LOWER(?) AND UserID != ?', [Username, id]);
    if (conflicts.length > 0) {
      return res.status(400).json({ message: 'Username is already taken.' });
    }

    let result;
    if (Password) {
      const hashedPassword = await bcrypt.hash(Password, 10);
      result = await db.query(
        'UPDATE users SET Name = ?, Role = ?, Username = ?, Password = ? WHERE UserID = ?',
        [Name, Role, Username, hashedPassword, id]
      );
    } else {
      result = await db.query(
        'UPDATE users SET Name = ?, Role = ?, Username = ? WHERE UserID = ?',
        [Name, Role, Username, id]
      );
    }

    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ message: 'User updated successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error updating user.' });
  }
});

// Delete User
app.delete('/api/users/:id', verifyToken, checkRole(['Admin']), async (req, res) => {
  const { id } = req.params;

  if (parseInt(id, 10) === req.user.UserID) {
    return res.status(400).json({ message: 'You cannot delete your own account.' });
  }

  try {
    const result = await db.query('DELETE FROM users WHERE UserID = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: 'User not found.' });
    }
    res.json({ message: 'User deleted successfully.' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error deleting user.' });
  }
});


// ==========================================
// ANALYTICS & DASHBOARD ENDPOINTS
// ==========================================

app.get('/api/dashboard', verifyToken, async (req, res) => {
  try {
    const todayStr = new Date().toISOString().split('T')[0];

    // 1. Total Medicines
    const countResult = await db.query('SELECT COUNT(*) as count FROM medicines');
    const totalMedicines = countResult[0].count;

    // 2. Low-Stock Alerts
    // Medicine is low stock if the sum of all its batch stock <= ReorderLevel
    const medicines = await db.query('SELECT MedID, MedName, ReorderLevel, Unit FROM medicines');
    const lowStockAlerts = [];
    let lowStockCount = 0;

    for (const med of medicines) {
      const stockRes = await db.query('SELECT SUM(Quantity) as totalStock FROM stock WHERE MedID = ?', [med.MedID]);
      const currentStock = stockRes[0].totalStock || 0;
      if (currentStock <= med.ReorderLevel) {
        lowStockCount++;
        lowStockAlerts.push({
          MedID: med.MedID,
          MedName: med.MedName,
          ReorderLevel: med.ReorderLevel,
          CurrentStock: currentStock,
          Unit: med.Unit
        });
      }
    }

    // 3. Expiring Medicines (expiring in next 30 days)
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(thirtyDaysLater.getDate() + 30);
    const thirtyDaysLaterStr = thirtyDaysLater.toISOString().split('T')[0];

    const expiringStock = await db.query(`
      SELECT s.*, m.MedName, m.Unit 
      FROM stock s 
      JOIN medicines m ON s.MedID = m.MedID 
      WHERE s.ExpiryDate >= ? AND s.ExpiryDate <= ? AND s.Quantity > 0
      ORDER BY s.ExpiryDate ASC`, [todayStr, thirtyDaysLaterStr]);
    
    const expiringCount = expiringStock.length;

    // 4. Recent Purchase Orders (last 5)
    const recentOrders = await db.query(`
      SELECT po.*, m.MedName, s.SuppName 
      FROM purchase_orders po
      JOIN medicines m ON po.MedID = m.MedID
      JOIN suppliers s ON po.SuppID = s.SuppID
      ORDER BY po.OrderID DESC 
      LIMIT 5`);

    // 5. Recent Dispensing History (last 5)
    const recentDispensing = await db.query(`
      SELECT d.*, m.MedName, u.Name as DispensedBy 
      FROM dispensing d
      JOIN medicines m ON d.MedID = m.MedID
      JOIN users u ON d.UserID = u.UserID
      ORDER BY d.DispID DESC 
      LIMIT 5`);

    // 6. Chart Data: Dispensing volume for the last 7 days
    const chartDataRaw = await db.query(`
      SELECT Date, SUM(Quantity) as total 
      FROM dispensing 
      WHERE Date >= ? 
      GROUP BY Date 
      ORDER BY Date ASC`, [
        new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0]
      ]);

    res.json({
      analytics: {
        totalMedicines,
        lowStockCount,
        expiringCount,
        recentOrdersCount: recentOrders.length
      },
      lowStockAlerts,
      expiringStock,
      recentOrders,
      recentDispensing,
      chartData: chartDataRaw
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error generating dashboard data.' });
  }
});


// ==========================================
// REPORT EXPORT ENDPOINTS
// ==========================================

// Get plain data lists for report generation
app.get('/api/reports/export', verifyToken, async (req, res) => {
  const { module: mod } = req.query;
  
  try {
    let rows = [];
    if (mod === 'medicines') {
      rows = await db.query('SELECT * FROM medicines ORDER BY MedName ASC');
      for (let row of rows) {
        const stockResult = await db.query('SELECT SUM(Quantity) as totalStock FROM stock WHERE MedID = ?', [row.MedID]);
        row.TotalStock = stockResult[0].totalStock || 0;
      }
    } else if (mod === 'stock') {
      rows = await db.query(`
        SELECT s.*, m.MedName, m.Category, m.Unit 
        FROM stock s 
        JOIN medicines m ON s.MedID = m.MedID 
        ORDER BY s.ExpiryDate ASC`);
    } else if (mod === 'suppliers') {
      rows = await db.query('SELECT * FROM suppliers ORDER BY SuppName ASC');
    } else if (mod === 'dispensing') {
      rows = await db.query(`
        SELECT d.*, m.MedName, m.Unit, u.Name as DispensedBy 
        FROM dispensing d
        JOIN medicines m ON d.MedID = m.MedID
        JOIN users u ON d.UserID = u.UserID
        ORDER BY d.Date DESC`);
    } else if (mod === 'purchase-orders') {
      rows = await db.query(`
        SELECT po.*, m.MedName, s.SuppName 
        FROM purchase_orders po
        JOIN medicines m ON po.MedID = m.MedID
        JOIN suppliers s ON po.SuppID = s.SuppID
        ORDER BY po.OrderDate DESC`);
    } else {
      return res.status(400).json({ message: 'Invalid module specified for report.' });
    }

    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error exporting reports.' });
  }
});

// Fallback: Redirect any unknown GET requests to frontend index.html (client-side routing fallback)
app.get('*', (req, res) => {
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// Start DB & Listen
db.setupDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server: Running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize database tables:', err);
    process.exit(1);
  });
