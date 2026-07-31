// ==========================================
// STATE MANAGEMENT & GLOBALS
// ==========================================

let currentUser = null;
let activeTab = 'dashboard';

// Paginated state variables
const paginationState = {
  medicines: { page: 1, limit: 10, totalPages: 1 },
  stock: { page: 1, limit: 10, totalPages: 1 },
  suppliers: { page: 1, limit: 10, totalPages: 1 },
  purchaseOrders: { page: 1, limit: 10, totalPages: 1 },
  dispensing: { page: 1, limit: 10, totalPages: 1 }
};

// Global chart references
let trendsChart = null;

// ==========================================
// DOM CONTENT LOADED
// ==========================================

document.addEventListener('DOMContentLoaded', () => {
  initApp();
  setupEventListeners();
});

// ==========================================
// INITIALIZATION
// ==========================================

function initApp() {
  const token = localStorage.getItem('token');
  const userJson = localStorage.getItem('user');

  // Set current date in header
  const dateOptions = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
  document.getElementById('current-date-display').textContent = new Date().toLocaleDateString('en-US', dateOptions);

  if (token && userJson) {
    currentUser = JSON.parse(userJson);
    
    // UI adjust for roles
    document.body.className = `role-${currentUser.Role.replace(/\s+/g, '-')}`;
    document.getElementById('user-display-name').textContent = currentUser.Name;
    document.getElementById('user-display-role').textContent = currentUser.Role;
    
    // Transition UI
    document.getElementById('login-overlay').classList.remove('active');
    document.getElementById('app-container').style.display = 'flex';
    
    // Switch to default dashboard tab
    switchTab('dashboard');
    loadDropdowns();
  } else {
    // Show login overlay
    document.getElementById('login-overlay').classList.add('active');
    document.getElementById('app-container').style.display = 'none';
  }
}

// ==========================================
// EVENT LISTENERS
// ==========================================

function setupEventListeners() {
  // Login Form
  document.getElementById('login-form').addEventListener('submit', handleLogin);
  
  // Logout Button
  document.getElementById('logout-btn').addEventListener('click', handleLogout);

  // Sidebar Menu Navigation
  document.querySelectorAll('.menu-item').forEach(item => {
    item.addEventListener('click', (e) => {
      e.preventDefault();
      const target = item.getAttribute('data-target');
      switchTab(target);
    });
  });

  // Modal Closures (Cancel / X-mark)
  document.querySelectorAll('.modal-close, .modal-cancel').forEach(btn => {
    btn.addEventListener('click', () => {
      const modal = btn.closest('.modal');
      closeModal(modal.id);
    });
  });

  // Click outside modal to close
  document.querySelectorAll('.modal').forEach(modal => {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) {
        closeModal(modal.id);
      }
    });
  });

  // Export Reports Dialog open
  document.getElementById('export-reports-btn').addEventListener('click', () => {
    openModal('reports-modal');
  });

  // Report Actions
  document.getElementById('download-csv-btn').addEventListener('click', exportCSV);
  document.getElementById('print-report-btn').addEventListener('click', generatePrintReport);

  // Inventory Notification Alerts Panel Toggle
  document.getElementById('header-alerts-trigger').addEventListener('click', toggleAlertsSidebar);
  document.getElementById('alerts-sidebar-close').addEventListener('click', toggleAlertsSidebar);
  document.getElementById('alerts-sidebar-overlay').addEventListener('click', toggleAlertsSidebar);

  // --- CRUD Button Triggers ---
  
  // Medicines Panel
  document.getElementById('add-medicine-btn').addEventListener('click', () => {
    document.getElementById('medicine-form').reset();
    document.getElementById('med-id').value = '';
    document.getElementById('medicine-modal-title').textContent = 'Add New Medicine';
    openModal('medicine-modal');
  });
  document.getElementById('medicine-search').addEventListener('input', debounce(() => {
    paginationState.medicines.page = 1;
    loadMedicinesData();
  }, 350));
  document.getElementById('medicine-filter-category').addEventListener('change', () => {
    paginationState.medicines.page = 1;
    loadMedicinesData();
  });
  document.getElementById('medicine-form').addEventListener('submit', handleMedicineSubmit);

  // Stock Panel
  document.getElementById('add-stock-btn').addEventListener('click', () => {
    document.getElementById('stock-form').reset();
    document.getElementById('stock-id').value = '';
    document.getElementById('stock-modal-title').textContent = 'Add Stock Batch';
    
    // Set default manufacture (today) & expiry date (1 year later)
    const today = new Date();
    const expiry = new Date();
    expiry.setFullYear(today.getFullYear() + 1);
    document.getElementById('stock-mfg').value = today.toISOString().split('T')[0];
    document.getElementById('stock-exp').value = expiry.toISOString().split('T')[0];
    
    openModal('stock-modal');
  });
  document.getElementById('stock-search').addEventListener('input', debounce(() => {
    paginationState.stock.page = 1;
    loadStockData();
  }, 350));
  document.getElementById('stock-filter-location').addEventListener('change', () => {
    paginationState.stock.page = 1;
    loadStockData();
  });
  document.getElementById('stock-form').addEventListener('submit', handleStockSubmit);

  // Suppliers Panel
  document.getElementById('add-supplier-btn').addEventListener('click', () => {
    document.getElementById('supplier-form').reset();
    document.getElementById('supp-id').value = '';
    document.getElementById('supplier-modal-title').textContent = 'Add Supplier';
    openModal('supplier-modal');
  });
  document.getElementById('supplier-search').addEventListener('input', debounce(() => {
    paginationState.suppliers.page = 1;
    loadSuppliersData();
  }, 350));
  document.getElementById('supplier-form').addEventListener('submit', handleSupplierSubmit);

  // Purchase Orders Panel
  document.getElementById('add-po-btn').addEventListener('click', () => {
    document.getElementById('po-form').reset();
    document.getElementById('po-id').value = '';
    document.getElementById('po-modal-title').textContent = 'Create Purchase Order';
    document.getElementById('po-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('po-status').value = 'Pending';
    openModal('po-modal');
  });
  document.getElementById('po-filter-status').addEventListener('change', () => {
    paginationState.purchaseOrders.page = 1;
    loadPurchaseOrdersData();
  });
  document.getElementById('po-form').addEventListener('submit', handlePOSubmit);

  // Dispensing Panel
  document.getElementById('add-dispensing-btn').addEventListener('click', () => {
    document.getElementById('dispense-form').reset();
    document.getElementById('disp-date').value = new Date().toISOString().split('T')[0];
    document.getElementById('disp-stock-hint').textContent = 'Please select a medicine to see available stock.';
    openModal('dispensing-modal');
  });
  document.getElementById('dispensing-search').addEventListener('input', debounce(() => {
    paginationState.dispensing.page = 1;
    loadDispensingData();
  }, 350));
  document.getElementById('dispense-form').addEventListener('submit', handleDispenseSubmit);
  document.getElementById('disp-med-id').addEventListener('change', updateDispenseStockHint);

  // Users Accounts Panel (Admin Only)
  document.getElementById('add-user-btn').addEventListener('click', () => {
    document.getElementById('user-form').reset();
    document.getElementById('user-id').value = '';
    document.getElementById('user-modal-title').textContent = 'Create User Account';
    document.getElementById('user-password').required = true;
    document.getElementById('user-password-hint').style.display = 'none';
    openModal('user-modal');
  });
  document.getElementById('user-form').addEventListener('submit', handleUserSubmit);
}

// ==========================================
// LOGIN & LOGOUT FLOW
// ==========================================

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-username').value;
  const password = document.getElementById('login-password').value;

  try {
    const res = await API.post('/api/auth/login', { username, password });
    localStorage.setItem('token', res.token);
    localStorage.setItem('user', JSON.stringify(res.user));
    
    showToast('Success', `Welcome back, ${res.user.Name}!`, 'success');
    
    // Clear forms and reset state
    document.getElementById('login-form').reset();
    initApp();
  } catch (err) {
    showToast('Login Failed', err.message || 'Incorrect credentials', 'error');
  }
}

function handleLogout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  currentUser = null;
  
  showToast('Logged Out', 'You have been successfully logged out.', 'info');
  initApp();
}

// ==========================================
// NAVIGATION UTILITIES
// ==========================================

function switchTab(tabName) {
  activeTab = tabName;

  // Toggle active class in sidebar links
  document.querySelectorAll('.menu-item').forEach(item => {
    if (item.getAttribute('data-target') === tabName) {
      item.classList.add('active');
    } else {
      item.classList.remove('active');
    }
  });

  // Toggle active class on panels
  document.querySelectorAll('.panel').forEach(panel => {
    if (panel.id === `panel-${tabName}`) {
      panel.classList.add('active');
    } else {
      panel.classList.remove('active');
    }
  });

  // Set Page Header Details
  const titleMap = {
    dashboard: { title: 'Dashboard Analytics', subtitle: 'Overview of stock statuses, expiring batches, and trends.' },
    medicines: { title: 'Medicines Management', subtitle: 'Add, update, or remove pharmaceutical entries from catalog.' },
    stock: { title: 'Stock Batches Log', subtitle: 'Detailed record of physical batches, expiry periods, and shelf locations.' },
    suppliers: { title: 'Supplier Contacts', subtitle: 'Directory of approved medicine providers.' },
    'purchase-orders': { title: 'Purchase Orders', subtitle: 'Issue, track, and receive system reorders.' },
    dispensing: { title: 'Dispensing Register', subtitle: 'Track patient medicine payouts and reduce active stock.' },
    users: { title: 'User Accounts Portal', subtitle: 'Manage employee portal credentials and access privileges.' }
  };

  const header = titleMap[tabName];
  if (header) {
    document.getElementById('page-title').textContent = header.title;
    document.getElementById('page-subtitle').textContent = header.subtitle;
  }

  // Reload data for target tab
  if (tabName === 'dashboard') loadDashboardData();
  if (tabName === 'medicines') loadMedicinesData();
  if (tabName === 'stock') loadStockData();
  if (tabName === 'suppliers') loadSuppliersData();
  if (tabName === 'purchase-orders') loadPurchaseOrdersData();
  if (tabName === 'dispensing') loadDispensingData();
  if (tabName === 'users') loadUsersData();
}

// ==========================================
// MODAL CONTROLLERS
// ==========================================

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('active');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('active');
}

// ==========================================
// ALERTS SIDEBAR
// ==========================================

function toggleAlertsSidebar() {
  const sidebar = document.getElementById('alerts-sidebar');
  const overlay = document.getElementById('alerts-sidebar-overlay');
  
  sidebar.classList.toggle('active');
  overlay.classList.toggle('active');
}

// ==========================================
// DEBOUNCE FUNCTION
// ==========================================

function debounce(func, delay) {
  let debounceTimer;
  return function() {
    const context = this;
    const args = arguments;
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => func.apply(context, args), delay);
  };
}

// ==========================================
// CHART GENERATOR
// ==========================================

function renderTrendsChart(dates, quantities) {
  const ctx = document.getElementById('dispensingTrendsChart').getContext('2d');
  
  if (trendsChart) {
    trendsChart.destroy();
  }

  trendsChart = new Chart(ctx, {
    type: 'line',
    data: {
      labels: dates,
      datasets: [{
        label: 'Dispensed Quantity',
        data: quantities,
        borderColor: '#1abc9c',
        backgroundColor: 'rgba(26, 188, 156, 0.08)',
        borderWidth: 3,
        tension: 0.35,
        fill: true,
        pointBackgroundColor: '#1abc9c',
        pointHoverBackgroundColor: '#12263f',
        pointHoverRadius: 6
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false }
      },
      scales: {
        y: {
          grid: { color: 'rgba(0, 0, 0, 0.05)' },
          ticks: { font: { family: 'Plus Jakarta Sans', size: 11 } }
        },
        x: {
          grid: { display: false },
          ticks: { font: { family: 'Plus Jakarta Sans', size: 11 } }
        }
      }
    }
  });
}

// ==========================================
// LOAD DATA DROPDOWNS
// ==========================================

async function loadDropdowns() {
  try {
    const medsRes = await API.get('/api/reports/export?module=medicines');
    const supsRes = await API.get('/api/reports/export?module=suppliers');
    
    // 1. Stock Modal Select
    const stockMedSelect = document.getElementById('stock-med-id');
    stockMedSelect.innerHTML = '<option value="">-- Choose Medicine --</option>';
    
    // 2. PO Modal Selects
    const poMedSelect = document.getElementById('po-med-id');
    const poSupSelect = document.getElementById('po-supp-id');
    poMedSelect.innerHTML = '<option value="">-- Choose Medicine --</option>';
    poSupSelect.innerHTML = '<option value="">-- Choose Supplier --</option>';

    // 3. Dispense Modal Select
    const dispMedSelect = document.getElementById('disp-med-id');
    dispMedSelect.innerHTML = '<option value="">-- Choose Medicine --</option>';

    medsRes.forEach(m => {
      const optStr = `<option value="${m.MedID}" data-price="${m.Price}">${m.MedName} (${m.Unit})</option>`;
      stockMedSelect.insertAdjacentHTML('beforeend', optStr);
      poMedSelect.insertAdjacentHTML('beforeend', optStr);
      dispMedSelect.insertAdjacentHTML('beforeend', optStr);
    });

    supsRes.forEach(s => {
      const optStr = `<option value="${s.SuppID}">${s.SuppName}</option>`;
      poSupSelect.insertAdjacentHTML('beforeend', optStr);
    });

  } catch (err) {
    console.error('Error fetching dropdowns:', err);
  }
}

// Helper to update stock status indicator inside dispense form
async function updateDispenseStockHint() {
  const medId = document.getElementById('disp-med-id').value;
  const hint = document.getElementById('disp-stock-hint');
  
  if (!medId) {
    hint.innerHTML = 'Please select a medicine to see available stock.';
    hint.className = 'form-hint-info';
    return;
  }

  try {
    const today = new Date().toISOString().split('T')[0];
    const stockList = await API.get('/api/reports/export?module=stock');
    
    // Filter down to this medicine's unexpired stock
    const activeStock = stockList.filter(s => s.MedID == medId && s.ExpiryDate >= today);
    const sum = activeStock.reduce((total, s) => total + s.Quantity, 0);

    if (sum === 0) {
      hint.innerHTML = '<span class="badge badge-red">Out of Stock!</span> Dispensing is blocked.';
      hint.className = 'form-hint-info text-red';
    } else {
      hint.innerHTML = `Available Stock: <strong>${sum}</strong> units (FEFO order will be applied).`;
      hint.className = 'form-hint-info text-teal';
    }
  } catch (err) {
    console.error(err);
  }
}

// ==========================================
// 1. DASHBOARD DATA LOADER
// ==========================================

async function loadDashboardData() {
  try {
    const data = await API.get('/api/dashboard');
    
    // Counters
    document.getElementById('stat-total-meds').textContent = data.analytics.totalMedicines;
    document.getElementById('stat-low-stock').textContent = data.analytics.lowStockCount;
    document.getElementById('stat-expiring').textContent = data.analytics.expiringCount;
    document.getElementById('stat-recent-orders').textContent = data.analytics.recentOrdersCount;
    
    // Notification Icon Counter Badge
    const alertCount = data.analytics.lowStockCount + data.analytics.expiringCount;
    const countBadge = document.getElementById('notification-count');
    if (alertCount > 0) {
      countBadge.textContent = alertCount;
      countBadge.style.display = 'block';
    } else {
      countBadge.style.display = 'none';
    }

    // Dashboard Badges
    document.getElementById('badge-low-stock').textContent = `${data.lowStockAlerts.length} Alerts`;
    document.getElementById('badge-expiring').textContent = `${data.expiringStock.length} Batches`;

    // Low Stock Table
    const lowStockBody = document.getElementById('dashboard-low-stock-body');
    lowStockBody.innerHTML = '';
    if (data.lowStockAlerts.length === 0) {
      lowStockBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No low stock alerts</td></tr>';
    } else {
      data.lowStockAlerts.forEach(item => {
        lowStockBody.insertAdjacentHTML('beforeend', `
          <tr>
            <td><strong>${item.MedName}</strong></td>
            <td>${item.ReorderLevel}</td>
            <td class="text-red font-weight-bold">${item.CurrentStock}</td>
            <td>${item.Unit}</td>
            <td>
              <button class="btn btn-primary btn-sm auth-write-only" onclick="triggerReorder(${item.MedID})">
                <i class="fa-solid fa-cart-shopping"></i> Reorder
              </button>
            </td>
          </tr>
        `);
      });
    }

    // Expiring Stock Table
    const expiringBody = document.getElementById('dashboard-expiring-body');
    expiringBody.innerHTML = '';
    if (data.expiringStock.length === 0) {
      expiringBody.innerHTML = '<tr><td colspan="5" class="text-center text-muted">No stock expiring in 30 days</td></tr>';
    } else {
      data.expiringStock.forEach(item => {
        expiringBody.insertAdjacentHTML('beforeend', `
          <tr>
            <td><strong>${item.MedName}</strong></td>
            <td><code>${item.BatchNo}</code></td>
            <td class="text-red">${formatDisplayDate(item.ExpiryDate)}</td>
            <td>${item.Quantity}</td>
            <td><span class="text-muted"><i class="fa-solid fa-location-dot"></i> ${item.Location}</span></td>
          </tr>
        `);
      });
    }

    // Recent Orders Table
    const ordersBody = document.getElementById('dashboard-orders-body');
    ordersBody.innerHTML = '';
    if (data.recentOrders.length === 0) {
      ordersBody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No orders found</td></tr>';
    } else {
      data.recentOrders.forEach(item => {
        const badgeColor = item.Status === 'Received' ? 'badge-green' : (item.Status === 'Cancelled' ? 'badge-red' : 'badge-orange');
        ordersBody.insertAdjacentHTML('beforeend', `
          <tr>
            <td><strong>${item.MedName}</strong></td>
            <td>${item.SuppName}</td>
            <td>${item.Quantity}</td>
            <td><span class="badge ${badgeColor}">${item.Status}</span></td>
          </tr>
        `);
      });
    }

    // Recent Dispensing Table
    const dispensingBody = document.getElementById('dashboard-dispensing-body');
    dispensingBody.innerHTML = '';
    if (data.recentDispensing.length === 0) {
      dispensingBody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">No dispensing history</td></tr>';
    } else {
      data.recentDispensing.forEach(item => {
        dispensingBody.insertAdjacentHTML('beforeend', `
          <tr>
            <td><strong>${item.MedName}</strong></td>
            <td>${item.Quantity} units</td>
            <td>${item.DispensedBy}</td>
            <td>${formatDisplayDate(item.Date)}</td>
          </tr>
        `);
      });
    }

    // Side alerts panel rendering
    const sidebarAlertsList = document.getElementById('alerts-sidebar-list');
    sidebarAlertsList.innerHTML = '';
    
    if (data.lowStockAlerts.length === 0 && data.expiringStock.length === 0) {
      sidebarAlertsList.innerHTML = '<p class="text-center text-muted pad-md">No critical alerts detected.</p>';
    } else {
      data.lowStockAlerts.forEach(item => {
        sidebarAlertsList.insertAdjacentHTML('beforeend', `
          <div class="alert-item alert-item-warning">
            <i class="fa-solid fa-triangle-exclamation alert-item-icon"></i>
            <div class="alert-item-content">
              <span class="alert-item-title">Low Stock: ${item.MedName}</span>
              <span class="alert-item-desc">Current quantity is only ${item.CurrentStock} (Reorder level is ${item.ReorderLevel}).</span>
              <span class="alert-item-meta auth-write-only"><a href="#" onclick="triggerReorder(${item.MedID}); return false;" class="text-orange"><i class="fa-solid fa-cart-shopping"></i> Dispatch Reorder</a></span>
            </div>
          </div>
        `);
      });

      data.expiringStock.forEach(item => {
        sidebarAlertsList.insertAdjacentHTML('beforeend', `
          <div class="alert-item alert-item-danger">
            <i class="fa-solid fa-hourglass-half alert-item-icon"></i>
            <div class="alert-item-content">
              <span class="alert-item-title">Batch Expiry Warning</span>
              <span class="alert-item-desc">${item.MedName} (Batch: ${item.BatchNo}) is expiring on ${formatDisplayDate(item.ExpiryDate)}.</span>
              <span class="alert-item-meta text-red"><i class="fa-solid fa-cubes"></i> Quantity: ${item.Quantity}</span>
            </div>
          </div>
        `);
      });
    }

    // Line Chart rendering
    const chartDates = [];
    const chartQuantities = [];
    
    // Fill the last 7 days chart array with 0s first, then inject results
    const today = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(today.getDate() - i);
      const str = d.toISOString().split('T')[0];
      chartDates.push(str);
      
      const record = data.chartData.find(item => item.Date.substring(0, 10) === str);
      chartQuantities.push(record ? record.total : 0);
    }
    
    // Format label strings (e.g. "Jun 06")
    const formattedLabels = chartDates.map(d => {
      const dateObj = new Date(d);
      return dateObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    });

    renderTrendsChart(formattedLabels, chartQuantities);

  } catch (err) {
    showToast('Dashboard Sync Error', 'Could not refresh statistics metrics.', 'error');
  }
}

// Special shortcut reorder trigger on low-stock item
window.triggerReorder = function(medId) {
  // Toggle sidebar out if active
  document.getElementById('alerts-sidebar').classList.remove('active');
  document.getElementById('alerts-sidebar-overlay').classList.remove('active');

  // Open modal
  document.getElementById('po-form').reset();
  document.getElementById('po-id').value = '';
  document.getElementById('po-modal-title').textContent = 'Create Purchase Order';
  document.getElementById('po-med-id').value = medId;
  document.getElementById('po-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('po-status').value = 'Pending';
  
  openModal('po-modal');
};

// ==========================================
// 2. MEDICINES MODULE DATA LOADER
// ==========================================

async function loadMedicinesData() {
  const search = document.getElementById('medicine-search').value;
  const category = document.getElementById('medicine-filter-category').value;
  const { page, limit } = paginationState.medicines;

  try {
    const res = await API.get(`/api/medicines?search=${encodeURIComponent(search)}&category=${encodeURIComponent(category)}&page=${page}&limit=${limit}`);
    
    const body = document.getElementById('medicine-table-body');
    body.innerHTML = '';

    if (res.data.length === 0) {
      body.innerHTML = '<tr><td colspan="8" class="text-center">No medicines cataloged in database.</td></tr>';
      document.getElementById('medicine-pagination').innerHTML = '';
      return;
    }

    res.data.forEach(med => {
      // Reorder level warning check
      const lowStockClass = med.TotalStock <= med.ReorderLevel ? 'row-warning' : '';
      
      body.insertAdjacentHTML('beforeend', `
        <tr class="${lowStockClass}">
          <td><strong>MED-${med.MedID}</strong></td>
          <td><strong>${med.MedName}</strong></td>
          <td><span class="badge badge-blue">${med.Category}</span></td>
          <td>${med.Unit}</td>
          <td>${med.ReorderLevel}</td>
          <td>$${parseFloat(med.Price).toFixed(2)}</td>
          <td><span class="font-weight-bold ${med.TotalStock <= med.ReorderLevel ? 'text-orange' : 'text-teal'}">${med.TotalStock}</span></td>
          <td class="auth-write-only">
            <button class="btn btn-outline btn-sm" onclick="editMedicine(${JSON.stringify(med).replace(/"/g, '&quot;')})">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteMedicine(${med.MedID})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </td>
        </tr>
      `);
    });

    paginationState.medicines.totalPages = res.pagination.totalPages;
    renderPagination('medicine-pagination', res.pagination, (newPage) => {
      paginationState.medicines.page = newPage;
      loadMedicinesData();
    });

  } catch (err) {
    showToast('Failed to load medicines', err.message, 'error');
  }
}

// Medicine Submit
async function handleMedicineSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('med-id').value;
  const MedName = document.getElementById('med-name').value;
  const Category = document.getElementById('med-category').value;
  const Unit = document.getElementById('med-unit').value;
  const ReorderLevel = parseInt(document.getElementById('med-reorder').value, 10);
  const Price = parseFloat(document.getElementById('med-price').value);

  const payload = { MedName, Category, Unit, ReorderLevel, Price };

  try {
    if (id) {
      // Edit
      await API.put(`/api/medicines/${id}`, payload);
      showToast('Medicine Updated', `Successfully updated catalog: ${MedName}.`, 'success');
    } else {
      // Create
      await API.post('/api/medicines', payload);
      showToast('Medicine Created', `Successfully registered ${MedName}.`, 'success');
    }
    
    closeModal('medicine-modal');
    loadDropdowns();
    loadMedicinesData();
  } catch (err) {
    showToast('Catalog Update Failed', err.message, 'error');
  }
}

window.editMedicine = function(med) {
  document.getElementById('med-id').value = med.MedID;
  document.getElementById('med-name').value = med.MedName;
  document.getElementById('med-category').value = med.Category;
  document.getElementById('med-unit').value = med.Unit;
  document.getElementById('med-reorder').value = med.ReorderLevel;
  document.getElementById('med-price').value = med.Price;
  document.getElementById('medicine-modal-title').textContent = 'Edit Medicine Details';
  
  openModal('medicine-modal');
};

window.deleteMedicine = async function(id) {
  if (!confirm('Are you sure you want to delete this medicine? All linked stock batches and purchase orders will be deleted!')) return;

  try {
    await API.delete(`/api/medicines/${id}`);
    showToast('Medicine Deleted', 'Database record wiped.', 'success');
    loadDropdowns();
    loadMedicinesData();
  } catch (err) {
    showToast('Delete Action Blocked', err.message, 'error');
  }
};

// ==========================================
// 3. STOCK MODULE DATA LOADER
// ==========================================

async function loadStockData() {
  const search = document.getElementById('stock-search').value;
  const location = document.getElementById('stock-filter-location').value;
  const { page, limit } = paginationState.stock;

  try {
    const res = await API.get(`/api/stock?search=${encodeURIComponent(search)}&location=${encodeURIComponent(location)}&page=${page}&limit=${limit}`);
    
    const body = document.getElementById('stock-table-body');
    body.innerHTML = '';

    if (res.data.length === 0) {
      body.innerHTML = '<tr><td colspan="9" class="text-center">No inventory batches loaded.</td></tr>';
      document.getElementById('stock-pagination').innerHTML = '';
      return;
    }

    const today = new Date();
    const thirtyDaysLater = new Date();
    thirtyDaysLater.setDate(today.getDate() + 30);

    res.data.forEach(item => {
      const expDateObj = new Date(item.ExpiryDate);
      let statusBadge = '<span class="badge badge-green">Healthy</span>';
      let rowClass = '';

      if (expDateObj <= today) {
        statusBadge = '<span class="badge badge-red">Expired</span>';
        rowClass = 'row-danger';
      } else if (expDateObj <= thirtyDaysLater) {
        statusBadge = '<span class="badge badge-red">Expiring Soon</span>';
        rowClass = 'row-danger';
      } else if (item.Quantity === 0) {
        statusBadge = '<span class="badge badge-orange">Empty</span>';
        rowClass = 'row-warning';
      }

      body.insertAdjacentHTML('beforeend', `
        <tr class="${rowClass}">
          <td><strong>STK-${item.StockID}</strong></td>
          <td><strong>${item.MedName}</strong></td>
          <td><code>${item.BatchNo}</code></td>
          <td>${item.Quantity} ${item.Unit}</td>
          <td>${formatDisplayDate(item.ManufactureDate)}</td>
          <td><strong class="${expDateObj <= thirtyDaysLater ? 'text-red' : ''}">${formatDisplayDate(item.ExpiryDate)}</strong></td>
          <td><i class="fa-solid fa-location-dot text-muted"></i> ${item.Location}</td>
          <td>${statusBadge}</td>
          <td class="auth-write-only">
            <button class="btn btn-outline btn-sm" onclick="editStock(${JSON.stringify(item).replace(/"/g, '&quot;')})">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteStock(${item.StockID})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </td>
        </tr>
      `);
    });

    paginationState.stock.totalPages = res.pagination.totalPages;
    renderPagination('stock-pagination', res.pagination, (newPage) => {
      paginationState.stock.page = newPage;
      loadStockData();
    });

  } catch (err) {
    showToast('Failed to load stock', err.message, 'error');
  }
}

// Stock Submit
async function handleStockSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('stock-id').value;
  const MedID = document.getElementById('stock-med-id').value;
  const BatchNo = document.getElementById('stock-batch').value;
  const Quantity = parseInt(document.getElementById('stock-qty').value, 10);
  const ManufactureDate = document.getElementById('stock-mfg').value;
  const ExpiryDate = document.getElementById('stock-exp').value;
  const Location = document.getElementById('stock-location').value;

  const payload = { MedID, BatchNo, Quantity, ManufactureDate, ExpiryDate, Location };

  try {
    if (id) {
      await API.put(`/api/stock/${id}`, payload);
      showToast('Stock Adjusted', `Batch ${BatchNo} quantities adjusted successfully.`, 'success');
    } else {
      await API.post('/api/stock', payload);
      showToast('Batch Cataloged', `Successfully stocked ${BatchNo}.`, 'success');
    }
    
    closeModal('stock-modal');
    loadStockData();
  } catch (err) {
    showToast('Stock Load Failed', err.message, 'error');
  }
}

window.editStock = function(item) {
  document.getElementById('stock-id').value = item.StockID;
  document.getElementById('stock-med-id').value = item.MedID;
  document.getElementById('stock-batch').value = item.BatchNo;
  document.getElementById('stock-qty').value = item.Quantity;
  
  // Format dates to YYYY-MM-DD
  document.getElementById('stock-mfg').value = item.ManufactureDate.substring(0, 10);
  document.getElementById('stock-exp').value = item.ExpiryDate.substring(0, 10);
  document.getElementById('stock-location').value = item.Location;
  
  document.getElementById('stock-modal-title').textContent = 'Edit Stock Entry';
  openModal('stock-modal');
};

window.deleteStock = async function(id) {
  if (!confirm('Are you sure you want to remove this stock batch?')) return;

  try {
    await API.delete(`/api/stock/${id}`);
    showToast('Batch Deleted', 'Physical inventory row cleared.', 'success');
    loadStockData();
  } catch (err) {
    showToast('Delete Failed', err.message, 'error');
  }
};

// ==========================================
// 4. SUPPLIERS MODULE DATA LOADER
// ==========================================

async function loadSuppliersData() {
  const search = document.getElementById('supplier-search').value;
  const { page, limit } = paginationState.suppliers;

  try {
    const res = await API.get(`/api/suppliers?search=${encodeURIComponent(search)}&page=${page}&limit=${limit}`);
    
    const body = document.getElementById('suppliers-table-body');
    body.innerHTML = '';

    if (res.data.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="text-center">No suppliers in system database.</td></tr>';
      document.getElementById('suppliers-pagination').innerHTML = '';
      return;
    }

    res.data.forEach(sup => {
      body.insertAdjacentHTML('beforeend', `
        <tr>
          <td><strong>SUP-${sup.SuppID}</strong></td>
          <td><strong>${sup.SuppName}</strong></td>
          <td>${sup.ContactPerson}</td>
          <td><a href="tel:${sup.Phone}" class="text-teal"><i class="fa-solid fa-phone"></i> ${sup.Phone}</a></td>
          <td><a href="mailto:${sup.Email}" class="text-teal"><i class="fa-regular fa-envelope"></i> ${sup.Email}</a></td>
          <td><span class="text-muted">${sup.Address}</span></td>
          <td class="auth-write-only">
            <button class="btn btn-outline btn-sm" onclick="editSupplier(${JSON.stringify(sup).replace(/"/g, '&quot;')})">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button class="btn btn-danger btn-sm" onclick="deleteSupplier(${sup.SuppID})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </td>
        </tr>
      `);
    });

    paginationState.suppliers.totalPages = res.pagination.totalPages;
    renderPagination('suppliers-pagination', res.pagination, (newPage) => {
      paginationState.suppliers.page = newPage;
      loadSuppliersData();
    });

  } catch (err) {
    showToast('Failed to load suppliers', err.message, 'error');
  }
}

// Supplier Submit
async function handleSupplierSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('supp-id').value;
  const SuppName = document.getElementById('supp-name').value;
  const ContactPerson = document.getElementById('supp-contact').value;
  const Phone = document.getElementById('supp-phone').value;
  const Email = document.getElementById('supp-email').value;
  const Address = document.getElementById('supp-address').value;

  const payload = { SuppName, ContactPerson, Phone, Email, Address };

  try {
    if (id) {
      await API.put(`/api/suppliers/${id}`, payload);
      showToast('Supplier Updated', `Details for ${SuppName} adjusted.`, 'success');
    } else {
      await API.post('/api/suppliers', payload);
      showToast('Supplier Created', `Successfully cataloged provider ${SuppName}.`, 'success');
    }
    
    closeModal('supplier-modal');
    loadDropdowns();
    loadSuppliersData();
  } catch (err) {
    showToast('Supplier Save Failed', err.message, 'error');
  }
}

window.editSupplier = function(sup) {
  document.getElementById('supp-id').value = sup.SuppID;
  document.getElementById('supp-name').value = sup.SuppName;
  document.getElementById('supp-contact').value = sup.ContactPerson;
  document.getElementById('supp-phone').value = sup.Phone;
  document.getElementById('supp-email').value = sup.Email;
  document.getElementById('supp-address').value = sup.Address;
  
  document.getElementById('supplier-modal-title').textContent = 'Edit Supplier Profile';
  openModal('supplier-modal');
};

window.deleteSupplier = async function(id) {
  if (!confirm('Are you sure you want to delete this supplier? All linked purchase orders will be deleted!')) return;

  try {
    await API.delete(`/api/suppliers/${id}`);
    showToast('Supplier Removed', 'Supplier record deleted.', 'success');
    loadDropdowns();
    loadSuppliersData();
  } catch (err) {
    showToast('Delete Failed', err.message, 'error');
  }
};

// ==========================================
// 5. PURCHASE ORDERS MODULE DATA LOADER
// ==========================================

async function loadPurchaseOrdersData() {
  const status = document.getElementById('po-filter-status').value;
  const { page, limit } = paginationState.purchaseOrders;

  try {
    const res = await API.get(`/api/purchase-orders?status=${encodeURIComponent(status)}&page=${page}&limit=${limit}`);
    
    const body = document.getElementById('po-table-body');
    body.innerHTML = '';

    if (res.data.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="text-center">No active purchase orders found.</td></tr>';
      document.getElementById('po-pagination').innerHTML = '';
      return;
    }

    res.data.forEach(po => {
      const badgeColor = po.Status === 'Received' ? 'badge-green' : (po.Status === 'Cancelled' ? 'badge-red' : 'badge-orange');
      
      let receiveActionBtn = '';
      if (po.Status === 'Pending') {
        receiveActionBtn = `
          <button class="btn btn-secondary btn-sm" onclick="receivePurchaseOrder(${po.OrderID})">
            <i class="fa-solid fa-truck-ramp-box"></i> Receive Stock
          </button>
        `;
      }

      body.insertAdjacentHTML('beforeend', `
        <tr>
          <td><strong>ORD-${po.OrderID}</strong></td>
          <td><strong>${po.MedName}</strong></td>
          <td>${po.SuppName}</td>
          <td>${po.Quantity} ${po.Unit}</td>
          <td>${formatDisplayDate(po.OrderDate)}</td>
          <td><span class="badge ${badgeColor}">${po.Status}</span></td>
          <td class="auth-write-only">
            ${receiveActionBtn}
            <button class="btn btn-outline btn-sm" onclick="editPurchaseOrder(${JSON.stringify(po).replace(/"/g, '&quot;')})">
              <i class="fa-solid fa-pen"></i> Edit
            </button>
            <button class="btn btn-danger btn-sm" onclick="deletePurchaseOrder(${po.OrderID})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </td>
        </tr>
      `);
    });

    paginationState.purchaseOrders.totalPages = res.pagination.totalPages;
    renderPagination('po-pagination', res.pagination, (newPage) => {
      paginationState.purchaseOrders.page = newPage;
      loadPurchaseOrdersData();
    });

  } catch (err) {
    showToast('Failed to load purchase orders', err.message, 'error');
  }
}

// PO Submit
async function handlePOSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('po-id').value;
  const MedID = document.getElementById('po-med-id').value;
  const SuppID = document.getElementById('po-supp-id').value;
  const Quantity = parseInt(document.getElementById('po-qty').value, 10);
  const OrderDate = document.getElementById('po-date').value;
  const Status = document.getElementById('po-status').value;

  const payload = { MedID, SuppID, Quantity, OrderDate, Status };

  try {
    if (id) {
      await API.put(`/api/purchase-orders/${id}`, payload);
      showToast('Order Updated', `Purchase order details modified successfully.`, 'success');
    } else {
      await API.post('/api/purchase-orders', payload);
      showToast('Order Placed', `Purchase order created.`, 'success');
    }
    
    closeModal('po-modal');
    loadPurchaseOrdersData();
  } catch (err) {
    showToast('Order Creation Failed', err.message, 'error');
  }
}

window.receivePurchaseOrder = async function(id) {
  if (!confirm('Mark this order as received? This will automatically generate a new healthy stock batch in the logs.')) return;

  try {
    const res = await API.post(`/api/purchase-orders/${id}/receive`);
    showToast('Cargo Received', `Auto-created stock batch: ${res.batchNo}`, 'success');
    loadPurchaseOrdersData();
  } catch (err) {
    showToast('Intake Failed', err.message, 'error');
  }
};

window.editPurchaseOrder = function(po) {
  document.getElementById('po-id').value = po.OrderID;
  document.getElementById('po-med-id').value = po.MedID;
  document.getElementById('po-supp-id').value = po.SuppID;
  document.getElementById('po-qty').value = po.Quantity;
  document.getElementById('po-date').value = po.OrderDate.substring(0, 10);
  document.getElementById('po-status').value = po.Status;
  
  document.getElementById('po-modal-title').textContent = 'Edit Purchase Order';
  openModal('po-modal');
};

window.deletePurchaseOrder = async function(id) {
  if (!confirm('Are you sure you want to delete this purchase order?')) return;

  try {
    await API.delete(`/api/purchase-orders/${id}`);
    showToast('Order Deleted', 'Purchase log deleted.', 'success');
    loadPurchaseOrdersData();
  } catch (err) {
    showToast('Delete Failed', err.message, 'error');
  }
};

// ==========================================
// 6. DISPENSING MODULE DATA LOADER
// ==========================================

async function loadDispensingData() {
  const search = document.getElementById('dispensing-search').value;
  const { page, limit } = paginationState.dispensing;

  try {
    const res = await API.get(`/api/dispensing?search=${encodeURIComponent(search)}&page=${page}&limit=${limit}`);
    
    const body = document.getElementById('dispensing-table-body');
    body.innerHTML = '';

    if (res.data.length === 0) {
      body.innerHTML = '<tr><td colspan="7" class="text-center">No medicines dispensed recently.</td></tr>';
      document.getElementById('dispensing-pagination').innerHTML = '';
      return;
    }

    res.data.forEach(item => {
      body.insertAdjacentHTML('beforeend', `
        <tr>
          <td><strong>DSP-${item.DispID}</strong></td>
          <td><strong>${item.MedName}</strong></td>
          <td><code>${item.PatientID}</code></td>
          <td>${item.Quantity} ${item.Unit}</td>
          <td>${formatDisplayDate(item.Date)}</td>
          <td><span class="text-teal"><i class="fa-solid fa-user-check"></i> ${item.DispensedBy}</span></td>
          <td class="admin-only">
            <button class="btn btn-danger btn-sm" onclick="deleteDispensing(${item.DispID})">
              <i class="fa-solid fa-trash"></i> Delete
            </button>
          </td>
        </tr>
      `);
    });

    paginationState.dispensing.totalPages = res.pagination.totalPages;
    renderPagination('dispensing-pagination', res.pagination, (newPage) => {
      paginationState.dispensing.page = newPage;
      loadDispensingData();
    });

  } catch (err) {
    showToast('Failed to load dispensing', err.message, 'error');
  }
}

// Dispensing Submit
async function handleDispenseSubmit(e) {
  e.preventDefault();
  const MedID = document.getElementById('disp-med-id').value;
  const Quantity = parseInt(document.getElementById('disp-qty').value, 10);
  const DateVal = document.getElementById('disp-date').value;
  const PatientID = document.getElementById('disp-patient-id').value;

  const payload = { MedID, Quantity, Date: DateVal, PatientID };

  try {
    await API.post('/api/dispensing', payload);
    showToast('Medicine Dispensed', 'Dispensing success. Inventory levels adjusted (FEFO).', 'success');
    
    closeModal('dispensing-modal');
    loadDispensingData();
  } catch (err) {
    showToast('Dispensing Blocked', err.message, 'error');
  }
}

window.deleteDispensing = async function(id) {
  if (!confirm('Are you sure you want to remove this dispensing record? Note: Stock levels will NOT be added back.')) return;

  try {
    await API.delete(`/api/dispensing/${id}`);
    showToast('Record Cleared', 'Payout receipt removed.', 'success');
    loadDispensingData();
  } catch (err) {
    showToast('Delete Failed', err.message, 'error');
  }
};

// ==========================================
// 7. USER MANAGEMENT (Admin Only)
// ==========================================

async function loadUsersData() {
  try {
    const data = await API.get('/api/users');
    
    const body = document.getElementById('users-table-body');
    body.innerHTML = '';

    if (data.length === 0) {
      body.innerHTML = '<tr><td colspan="5" class="text-center">No employee users created.</td></tr>';
      return;
    }

    data.forEach(user => {
      const isSelf = currentUser && user.UserID === currentUser.UserID;
      const deleteBtn = isSelf 
        ? '<span class="text-muted text-xs">Self (Active Session)</span>' 
        : `<button class="btn btn-danger btn-sm" onclick="deleteUser(${user.UserID})"><i class="fa-solid fa-trash"></i> Delete</button>`;
      
      body.insertAdjacentHTML('beforeend', `
        <tr>
          <td><strong>USR-${user.UserID}</strong></td>
          <td><strong>${user.Name}</strong></td>
          <td><span class="badge ${user.Role === 'Admin' ? 'badge-red' : (user.Role === 'Inventory Manager' ? 'badge-blue' : 'badge-green')}">${user.Role}</span></td>
          <td><code>${user.Username}</code></td>
          <td>
            <button class="btn btn-outline btn-sm" onclick="editUser(${JSON.stringify(user).replace(/"/g, '&quot;')})">
              <i class="fa-solid fa-user-pen"></i> Edit
            </button>
            ${deleteBtn}
          </td>
        </tr>
      `);
    });
  } catch (err) {
    showToast('Security Error', 'Unauthorized access to user registry.', 'error');
  }
}

async function handleUserSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('user-id').value;
  const Name = document.getElementById('user-name').value;
  const Role = document.getElementById('user-role').value;
  const Username = document.getElementById('user-username').value;
  const Password = document.getElementById('user-password').value;

  const payload = { Name, Role, Username };
  if (Password) payload.Password = Password;

  try {
    if (id) {
      await API.put(`/api/users/${id}`, payload);
      showToast('User Updated', 'Credentials adjusted.', 'success');
    } else {
      if (!Password) {
        showToast('Required Field', 'Password is required for new accounts.', 'error');
        return;
      }
      await API.post('/api/users', payload);
      showToast('User Created', `Employee account generated: ${Name}`, 'success');
    }
    
    closeModal('user-modal');
    loadUsersData();
  } catch (err) {
    showToast('Failed to save user', err.message, 'error');
  }
}

window.editUser = function(user) {
  document.getElementById('user-id').value = user.UserID;
  document.getElementById('user-name').value = user.Name;
  document.getElementById('user-role').value = user.Role;
  document.getElementById('user-username').value = user.Username;
  document.getElementById('user-password').value = '';
  document.getElementById('user-password').required = false;
  document.getElementById('user-password-hint').style.display = 'block';
  
  document.getElementById('user-modal-title').textContent = 'Edit User Account';
  openModal('user-modal');
};

window.deleteUser = async function(id) {
  if (!confirm('Are you sure you want to terminate this user login account?')) return;

  try {
    await API.delete(`/api/users/${id}`);
    showToast('User Blocked', 'Authentication tokens invalidated.', 'success');
    loadUsersData();
  } catch (err) {
    showToast('Action Blocked', err.message, 'error');
  }
};

// ==========================================
// PAGINATION BUILDER UTILITY
// ==========================================

function renderPagination(containerId, pagination, onPageChange) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const { total, page, limit, totalPages } = pagination;
  
  const startIdx = total === 0 ? 0 : (page - 1) * limit + 1;
  const endIdx = Math.min(page * limit, total);

  let html = `
    <div class="pagination-info">
      Showing <strong>${startIdx}</strong> to <strong>${endIdx}</strong> of <strong>${total}</strong> entries
    </div>
    <div class="pagination-controls">
      <button class="pagination-btn" id="${containerId}-prev" ${page === 1 ? 'disabled' : ''}>
        <i class="fa-solid fa-angle-left"></i>
      </button>
  `;

  // Page Numbers
  for (let i = 1; i <= totalPages; i++) {
    // Show first, last, and surrounding page numbers
    if (i === 1 || i === totalPages || (i >= page - 1 && i <= page + 1)) {
      html += `
        <button class="pagination-btn ${page === i ? 'active' : ''}" data-page="${i}">
          ${i}
        </button>
      `;
    } else if (i === page - 2 || i === page + 2) {
      html += `<span class="pagination-btn" style="border:none; cursor:default;">...</span>`;
    }
  }

  html += `
      <button class="pagination-btn" id="${containerId}-next" ${page === totalPages ? 'disabled' : ''}>
        <i class="fa-solid fa-angle-right"></i>
      </button>
    </div>
  `;

  container.innerHTML = html;

  // Add Listeners
  const prevBtn = document.getElementById(`${containerId}-prev`);
  const nextBtn = document.getElementById(`${containerId}-next`);

  if (prevBtn) prevBtn.addEventListener('click', () => onPageChange(page - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => onPageChange(page + 1));

  container.querySelectorAll('.pagination-btn[data-page]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetPage = parseInt(btn.getAttribute('data-page'), 10);
      onPageChange(targetPage);
    });
  });
}

// ==========================================
// REPORT EXPORT (CSV / PRINTING)
// ==========================================

async function exportCSV() {
  const moduleName = document.getElementById('report-module').value;
  try {
    const rawData = await API.get(`/api/reports/export?module=${moduleName}`);
    if (rawData.length === 0) {
      showToast('Export Warning', 'No datasheet records available to extract.', 'info');
      return;
    }

    // Build CSV string
    const headers = Object.keys(rawData[0]);
    let csvContent = headers.join(',') + '\r\n';

    rawData.forEach(row => {
      const line = headers.map(header => {
        let cell = row[header] === null || row[header] === undefined ? '' : row[header].toString();
        // Escape quotes
        if (cell.includes(',') || cell.includes('"') || cell.includes('\n')) {
          cell = `"${cell.replace(/"/g, '""')}"`;
        }
        return cell;
      });
      csvContent += line.join(',') + '\r\n';
    });

    // Trigger Download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    
    const dateStr = new Date().toISOString().split('T')[0];
    link.setAttribute('download', `med_inventory_${moduleName}_${dateStr}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    closeModal('reports-modal');
    showToast('Download Triggered', 'Your CSV datasheet is downloading.', 'success');
  } catch (err) {
    showToast('Export Error', 'CSV creation failed.', 'error');
  }
}

async function generatePrintReport() {
  const moduleName = document.getElementById('report-module').value;
  try {
    const rawData = await API.get(`/api/reports/export?module=${moduleName}`);
    if (rawData.length === 0) {
      showToast('Report Void', 'No data values available to render.', 'info');
      return;
    }

    // Remove old print sections if any
    const oldSec = document.getElementById('print-section');
    if (oldSec) oldSec.remove();

    // Setup Print Section
    const printSec = document.createElement('div');
    printSec.id = 'print-section';
    printSec.style.padding = '40px';

    const dateStr = new Date().toLocaleString();
    const titleMap = {
      medicines: 'Medicines Catalog Review Sheet',
      stock: 'Physical Stock Inventory Summary',
      suppliers: 'Approved Supplier Directory',
      'purchase-orders': 'Purchase Reorder Logbook',
      dispensing: 'Patient Payout Dispensing Register'
    };

    let tableHtml = '<table><thead><tr>';
    const cols = Object.keys(rawData[0]);
    
    // Header
    cols.forEach(col => {
      tableHtml += `<th>${col}</th>`;
    });
    tableHtml += '</tr></thead><tbody>';

    // Body
    rawData.forEach(row => {
      tableHtml += '<tr>';
      cols.forEach(col => {
        let val = row[col];
        if (col.toLowerCase().includes('date') && val) {
          val = formatDisplayDate(val);
        }
        tableHtml += `<td>${val === null || val === undefined ? '-' : val}</td>`;
      });
      tableHtml += '</tr>';
    });
    tableHtml += '</tbody></table>';

    printSec.innerHTML = `
      <div style="text-align: center; border-bottom: 2px solid var(--primary-teal); padding-bottom: 15px; margin-bottom: 25px;">
        <h1 style="color: var(--primary-teal); font-size: 28px; margin: 0 0 5px 0;">MediStock Inventory System</h1>
        <h2 style="font-size: 18px; margin: 0; color: var(--text-dark);">${titleMap[moduleName]}</h2>
        <p style="font-size: 11px; color: var(--text-muted); margin: 5px 0 0 0;">Report Generated: ${dateStr} | Operator ID: USR-${currentUser.UserID} (${currentUser.Name})</p>
      </div>
      ${tableHtml}
      <div style="margin-top: 50px; display: flex; justify-content: space-between;">
        <div style="text-align: center; width: 200px; border-top: 1px solid #aaa; padding-top: 8px;">
          <p style="font-size: 11px; margin: 0;">Authorized Operator Signature</p>
        </div>
        <div style="text-align: center; width: 200px; border-top: 1px solid #aaa; padding-top: 8px;">
          <p style="font-size: 11px; margin: 0;">System Verification Stamp</p>
        </div>
      </div>
    `;

    document.body.appendChild(printSec);
    closeModal('reports-modal');

    // Trigger Print
    window.print();
    
    // Cleanup afterwards
    setTimeout(() => {
      printSec.remove();
    }, 1000);

  } catch (err) {
    showToast('Print Setup Failed', 'Failed to gather report details.', 'error');
  }
}

// ==========================================
// DATE FORMATTER UTILITY
// ==========================================

function formatDisplayDate(dateStr) {
  if (!dateStr) return '-';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  
  const options = { year: 'numeric', month: 'short', day: '2-digit' };
  return d.toLocaleDateString('en-US', options);
}
