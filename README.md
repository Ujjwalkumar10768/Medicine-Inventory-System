# MediStock

MediStock is a full-stack medicine inventory management system designed for hospitals, pharmacies, and clinical supply teams. It provides inventory tracking, stock batch management, supplier management, procurement workflows, dispensing logs, and role-based access control.

## Features

- User authentication with JWT
- Role-based access for Admin, Pharmacist, and Inventory Manager
- Medicine catalog management
- Stock batch tracking with expiry and low-stock monitoring
- Supplier and purchase order management
- Dispensing records and patient tracking
- Dashboard with summary cards and trend analytics
- SQLite default database support with MySQL option available
- Responsive single-page frontend built with vanilla HTML, CSS, and JavaScript

## Tech Stack

- Frontend: HTML, CSS, JavaScript
- Backend: Node.js, Express.js
- Database: SQLite (default), MySQL compatible
- Security: bcryptjs, JWT
- CORS enabled for frontend-backend communication

## Project Structure

```text
.
├── backend/
│   ├── db.js
│   ├── med_inventory.db
│   ├── package.json
│   ├── reset-passwords.js
│   ├── server.js
│   ├── test-db.js
│   ├── test-login-api.js
│   └── test-users.js
├── frontend/
│   ├── css/
│   ├── index.html
│   └── js/
├── package.json
├── package-lock.json
└── README.md
```

## Default Login Credentials

The application seeds default users when the database is first created:

- Admin
  - Username: admin
  - Password: admin123
- Pharmacist
  - Username: pharmacist
  - Password: pharm123
- Inventory Manager
  - Username: manager
  - Password: mgr123

## Getting Started

### 1. Install dependencies

From the project root:

```bash
npm install
```

This installs the root package and automatically runs the backend install script.

### 2. Start the application

```bash
npm start
```

The backend server starts on port 5000 by default.

### 3. Open the frontend

Open the browser and go to:

```text
http://localhost:5000
```

## Backend Configuration

The backend uses SQLite by default. If you want to switch to MySQL, configure the environment variables in a `.env` file inside the `backend` folder.

Example:

```env
DB_TYPE=mysql
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=your_password
DB_NAME=medicine_inventory
DB_PORT=3306
JWT_SECRET=your_secret_key
PORT=5000
```

## Available Scripts

At the project root:

```bash
npm start
npm run dev
npm run install-backend
```

Inside the backend folder:

```bash
node server.js
```

## API Overview

The backend exposes REST API endpoints for:

- Authentication
  - POST /api/auth/login
  - GET /api/auth/profile
- Medicines
  - GET /api/medicines
  - POST /api/medicines
  - PUT /api/medicines/:id
  - DELETE /api/medicines/:id
- Stock
  - GET /api/stock
  - POST /api/stock
  - PUT /api/stock/:id
  - DELETE /api/stock/:id
- Suppliers
  - GET /api/suppliers
  - POST /api/suppliers
  - PUT /api/suppliers/:id
  - DELETE /api/suppliers/:id
- Purchase Orders
  - GET /api/purchase-orders
  - POST /api/purchase-orders
  - PUT /api/purchase-orders/:id
  - DELETE /api/purchase-orders/:id
- Dispensing
  - GET /api/dispensing
  - POST /api/dispensing
  - DELETE /api/dispensing/:id
- Users
  - GET /api/users
  - POST /api/users
  - PUT /api/users/:id
  - DELETE /api/users/:id

## Notes

- The application automatically creates the SQLite database and seed data on first run.
- The dashboard includes low-stock and expiry warnings to support inventory decisions.
- Role restrictions are enforced on sensitive actions such as medicine updates, supplier management, and user creation.

## License

This project is licensed under the ISC license.

## Author

UJJWAL KUMAR
