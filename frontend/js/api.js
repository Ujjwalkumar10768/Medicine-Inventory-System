// ==========================================
// TOAST NOTIFICATION UTILITY
// ==========================================

window.showToast = function(title, message, type = 'success') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  
  let iconClass = 'fa-circle-check';
  if (type === 'error') iconClass = 'fa-circle-exclamation';
  if (type === 'info') iconClass = 'fa-circle-info';

  toast.innerHTML = `
    <i class="fa-solid ${iconClass}"></i>
    <div class="toast-content">
      <span class="toast-title">${title}</span>
      <span class="toast-message">${message}</span>
    </div>
  `;

  container.appendChild(toast);

  // Auto remove toast after animation ends (5s total duration)
  setTimeout(() => {
    toast.remove();
  }, 5000);
};

// ==========================================
// API CLIENT WRAPPER
// ==========================================

const API = {
  // Base request handler
  async request(endpoint, options = {}) {
    const token = localStorage.getItem('token');
    
    // Set default headers
    const headers = {
      'Content-Type': 'application/json',
      ...options.headers
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const config = {
      ...options,
      headers
    };

    try {
      const response = await fetch(endpoint, config);
      
      // Handle Unauthorized status
      if (response.status === 401 || response.status === 403) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        
        // Show login overlay if not already visible
        document.getElementById('login-overlay').classList.add('active');
        document.getElementById('app-container').classList.remove('active');
        document.body.className = ''; // Remove roles
        
        const data = await response.json().catch(() => ({}));
        showToast('Session Expired', data.message || 'Please log in again.', 'error');
        throw new Error(data.message || 'Unauthorized');
      }

      const responseData = await response.json();
      
      if (!response.ok) {
        throw new Error(responseData.message || 'An error occurred during request.');
      }

      return responseData;
    } catch (err) {
      console.error(`API Error on ${endpoint}:`, err);
      throw err;
    }
  },

  // HTTP GET
  get(endpoint) {
    return this.request(endpoint, { method: 'GET' });
  },

  // HTTP POST
  post(endpoint, data) {
    return this.request(endpoint, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  // HTTP PUT
  put(endpoint, data) {
    return this.request(endpoint, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  },

  // HTTP DELETE
  delete(endpoint) {
    return this.request(endpoint, { method: 'DELETE' });
  }
};
