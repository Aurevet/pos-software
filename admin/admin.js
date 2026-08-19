// Admin panel (operator-only, separate from the tenant-facing POS app and
// its scripts.js). Talks to the same PHP backend but uses admin-auth.php /
// admin-tenants.php, which run under a completely separate session cookie
// (AdminAuth, not Auth) - see server/php/bootstrap.php.
const ADMIN_API_BASE = 'http://localhost:8000/api';

async function adminRequest(endpoint, method = 'GET', body = null, queryParams = {}) {
  const url = new URL(`${ADMIN_API_BASE}/${endpoint}.php`);
  Object.entries(queryParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include',
  };
  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url.toString(), options);
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }

  if (!response.ok) {
    throw new Error((data && data.error) || `Request failed: ${response.status}`);
  }

  return data;
}

function showMessage(el, text, isError = true) {
  if (!el) return;
  el.textContent = text;
  el.className = `form-message ${isError ? 'error' : 'success'}`;
  el.style.display = 'block';
}

function hideMessage(el) {
  if (!el) return;
  el.style.display = 'none';
}

function escapeHtml(value) {
  const div = document.createElement('div');
  div.textContent = value == null ? '' : String(value);
  return div.innerHTML;
}

// ===== login.html: combined one-time-setup / sign-in page =====
const adminLoginForm = document.getElementById('adminLoginForm');
if (adminLoginForm) {
  initAdminLoginPage();
}

async function initAdminLoginPage() {
  const formTitle = document.getElementById('adminFormTitle');
  const formSubtitle = document.getElementById('adminFormSubtitle');
  const displayNameGroup = document.getElementById('displayNameGroup');
  const confirmGroup = document.getElementById('confirmPasswordGroup');
  const submitButton = document.getElementById('adminSubmitButton');
  const message = document.getElementById('adminFormMessage');

  let mode = 'login';

  try {
    const status = await adminRequest('admin-auth', 'GET');
    if (status.admin) {
      window.location.href = 'index.html';
      return;
    }
    mode = status.needsSetup ? 'setup' : 'login';
  } catch (error) {
    // Backend unreachable - fall through with the login form; submitting
    // will surface a clear error instead of leaving the page blank.
  }

  if (mode === 'setup') {
    formTitle.textContent = 'Create your admin account';
    formSubtitle.textContent = 'Runs once. This form disables itself after the first admin account exists.';
    displayNameGroup.style.display = 'grid';
    confirmGroup.style.display = 'grid';
    submitButton.textContent = 'Create admin account';
  }

  adminLoginForm.addEventListener('submit', async event => {
    event.preventDefault();
    hideMessage(message);

    const username = document.getElementById('adminUsername')?.value.trim();
    const password = document.getElementById('adminPassword')?.value || '';

    if (mode === 'setup') {
      const confirmPassword = document.getElementById('adminConfirmPassword')?.value || '';
      const displayName = document.getElementById('adminDisplayName')?.value.trim();

      if (password.length < 8) {
        showMessage(message, 'Password must be at least 8 characters.');
        return;
      }
      if (password !== confirmPassword) {
        showMessage(message, 'Passwords do not match.');
        return;
      }

      try {
        await adminRequest('admin-auth', 'POST', { action: 'setup', username, password, displayName });
        window.location.href = 'index.html';
      } catch (error) {
        showMessage(message, error.message);
      }
      return;
    }

    try {
      await adminRequest('admin-auth', 'POST', { action: 'login', username, password });
      window.location.href = 'index.html';
    } catch (error) {
      showMessage(message, 'Invalid username or password.');
    }
  });
}

// ===== index.html: tenant dashboard =====
const tenantsTableBody = document.getElementById('tenantsTableBody');
if (tenantsTableBody) {
  initAdminDashboard();
}

async function initAdminDashboard() {
  try {
    const status = await adminRequest('admin-auth', 'GET');
    if (!status.admin) {
      window.location.href = 'login.html';
      return;
    }
    const nameEl = document.getElementById('adminName');
    if (nameEl) nameEl.textContent = status.admin.name || status.admin.username;
  } catch (error) {
    window.location.href = 'login.html';
    return;
  }

  const logoutButton = document.getElementById('adminLogoutButton');
  if (logoutButton) {
    logoutButton.addEventListener('click', async () => {
      try {
        await adminRequest('admin-auth', 'POST', { action: 'logout' });
      } catch (error) {
        // Ignore - redirect regardless.
      }
      window.location.href = 'login.html';
    });
  }

  const createForm = document.getElementById('createTenantForm');
  const createMessage = document.getElementById('createTenantMessage');
  if (createForm) {
    createForm.addEventListener('submit', async event => {
      event.preventDefault();
      hideMessage(createMessage);

      const payload = {
        name: document.getElementById('tenantName')?.value.trim(),
        region: document.getElementById('tenantRegion')?.value.trim(),
        timezone: document.getElementById('tenantTimezone')?.value.trim() || 'UTC',
        currency: document.getElementById('tenantCurrency')?.value.trim() || 'USD',
        username: document.getElementById('tenantUsername')?.value.trim(),
        password: document.getElementById('tenantPassword')?.value || '',
        displayName: document.getElementById('tenantDisplayName')?.value.trim(),
      };

      try {
        await adminRequest('admin-tenants', 'POST', payload);
        createForm.reset();
        showMessage(createMessage, `Tenant "${payload.name}" created. Hand the username/password to the customer securely.`, false);
        await loadTenants();
      } catch (error) {
        showMessage(createMessage, error.message);
      }
    });
  }

  await loadTenants();
}

async function loadTenants() {
  const listMessage = document.getElementById('tenantsListMessage');
  hideMessage(listMessage);
  try {
    const tenants = await adminRequest('admin-tenants', 'GET');
    renderTenants(tenants);
  } catch (error) {
    showMessage(listMessage, error.message);
  }
}

function renderTenants(tenants) {
  tenantsTableBody.innerHTML = '';

  if (!tenants.length) {
    const empty = document.createElement('p');
    empty.className = 'auth-note';
    empty.textContent = 'No tenants yet. Create one above.';
    tenantsTableBody.appendChild(empty);
    return;
  }

  tenants.forEach(tenant => {
    const row = document.createElement('div');
    row.className = 'table-row';

    const usersLabel = tenant.users.length ? tenant.users.map(u => u.username).join(', ') : '—';
    const isActive = tenant.status === 'active';

    row.innerHTML = `
      <span>${escapeHtml(tenant.name)}</span>
      <span>${escapeHtml(tenant.region || '—')}</span>
      <span>${escapeHtml(usersLabel)}</span>
      <span><span class="status-pill${isActive ? '' : ' suspended'}">${escapeHtml(tenant.status)}</span></span>
      <span>${escapeHtml((tenant.createdAt || '').slice(0, 10))}</span>
      <span class="tenant-actions"></span>
    `;

    const actionCell = row.querySelector('.tenant-actions');
    const toggleButton = document.createElement('button');
    toggleButton.type = 'button';
    toggleButton.className = 'secondary-button outline';
    toggleButton.textContent = isActive ? 'Suspend' : 'Activate';
    toggleButton.addEventListener('click', async () => {
      const nextStatus = isActive ? 'suspended' : 'active';
      toggleButton.disabled = true;
      const listMessage = document.getElementById('tenantsListMessage');
      hideMessage(listMessage);
      try {
        await adminRequest('admin-tenants', 'PUT', { status: nextStatus }, { id: tenant.id });
        await loadTenants();
      } catch (error) {
        toggleButton.disabled = false;
        showMessage(listMessage, error.message);
      }
    });
    actionCell.appendChild(toggleButton);

    tenantsTableBody.appendChild(row);
  });
}
