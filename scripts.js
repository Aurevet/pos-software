// ===== DATABASE LAYER =====
const DB_KEY = 'simplepos_products';
const SALES_KEY = 'simplepos_sales';
const API_BASE = 'http://localhost:8000/api';
const AUTH_KEY = 'simplepos_auth';
const AUTH_USER_KEY = 'simplepos_user';
const PUBLIC_PAGES = ['login.html', 'register.html'];

// Wipes every cached data key so a different tenant's data can never surface
// on a shared browser, even for the instant before a fresh backend sync
// completes. Called before writing a new session on login, and on logout.
// Prefix-based (not an enumerated list) so any cache key added later -
// per-list, per-table-cart, etc. - is swept automatically.
function clearAllTenantData() {
  Object.keys(localStorage)
    .filter(key => key.startsWith('simplepos_') && key !== AUTH_KEY && key !== AUTH_USER_KEY)
    .forEach(key => localStorage.removeItem(key));
}

function getCurrentPage() {
  return window.location.pathname.split('/').pop() || 'index.html';
}

function isLoggedIn() {
  return localStorage.getItem(AUTH_KEY) === '1';
}

function getCurrentUser() {
  const raw = localStorage.getItem(AUTH_USER_KEY);
  try {
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    return null;
  }
}

function setCurrentUser(user) {
  localStorage.setItem(AUTH_KEY, '1');
  localStorage.setItem(AUTH_USER_KEY, JSON.stringify(user));
}

async function logout() {
  try {
    await requestBackend('auth', 'POST', { action: 'logout' });
  } catch (error) {
    // Session may already be gone server-side; still clear locally below.
  }
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
  clearAllTenantData();
  window.location.href = 'login.html';
}

function setUserProfile() {
  const user = getCurrentUser();
  if (!user || !profilePill) return;
  const initials = (user.name || user.username || 'U')
    .split(' ')
    .map(part => part[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  profilePill.textContent = initials;
  profilePill.title = user.name || user.username || 'User';
}

function requireLogin() {
  const page = getCurrentPage();
  if (PUBLIC_PAGES.includes(page)) {
    if (isLoggedIn()) {
      window.location.href = 'index.html';
    }
    return;
  }

  if (!isLoggedIn()) {
    window.location.href = 'login.html';
  }
}

requireLogin();

async function requestBackend(endpoint, method = 'GET', body = null, queryParams = {}) {
  const url = new URL(`${API_BASE}/${endpoint}.php`);
  Object.entries(queryParams).forEach(([key, value]) => {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  });

  const options = {
    method,
    headers: { 'Content-Type': 'application/json' },
    credentials: 'include', // send the session cookie so the backend knows which tenant this is
  };
  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url.toString(), options);
  if (response.status === 401 && endpoint !== 'auth') {
    // Server session is gone/expired (or never existed - e.g. background
    // sync calls firing on login.html before anyone's logged in) - clear any
    // stale cache and bounce back to login, unless we're already there.
    clearAllTenantData();
    localStorage.removeItem(AUTH_KEY);
    localStorage.removeItem(AUTH_USER_KEY);
    if (!PUBLIC_PAGES.includes(getCurrentPage())) {
      window.location.href = 'login.html';
    }
    throw new Error('Session expired');
  }
  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Backend ${endpoint} request failed: ${response.status} ${text}`);
  }

  return response.json();
}

class ProductDB {
  static normalizeProducts(products) {
    return products.map(product => ({
      ...product,
      id: product.id || product.sku || `prod-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: product.createdAt || new Date().toISOString(),
      active: product.active !== false
    }));
  }

  static init() {
    if (!localStorage.getItem(DB_KEY)) {
      const seedProducts = [
        { sku: 'FSH-001', name: 'Red T-Shirt', category: 'fashion', description: 'Classic red cotton t-shirt', price: 19.99, cost: 8.00, stock: 25, minStock: 5, tax: 12, barcode: '1234567890001', unit: 'piece', active: true },
        { sku: 'FSH-002', name: 'Blue T-Shirt', category: 'fashion', description: 'Premium blue cotton t-shirt', price: 24.00, cost: 10.00, stock: 12, minStock: 5, tax: 12, barcode: '1234567890002', unit: 'piece', active: true },
        { sku: 'FSH-003', name: 'Black Jeans', category: 'fashion', description: 'Slim fit black denim jeans', price: 54.99, cost: 20.00, stock: 18, minStock: 3, tax: 12, barcode: '1234567890003', unit: 'piece', active: true },
        { sku: 'FSH-004', name: 'White Shirt', category: 'fashion', description: 'Formal white cotton shirt', price: 39.99, cost: 15.00, stock: 8, minStock: 2, tax: 12, barcode: '1234567890004', unit: 'piece', active: true },
        { sku: 'FSH-005', name: 'Gray Hoodie', category: 'fashion', description: 'Warm gray cotton hoodie', price: 49.99, cost: 18.00, stock: 14, minStock: 3, tax: 12, barcode: '1234567890005', unit: 'piece', active: true },
        { sku: 'FSH-014', name: 'Silver Watch', category: 'fashion', description: 'Elegant silver wristwatch', price: 210.00, cost: 80.00, stock: 5, minStock: 1, tax: 12, barcode: '1234567890006', unit: 'piece', active: true },
        { sku: 'ELE-001', name: 'USB-C Cable', category: 'electronics', description: 'Fast charging USB-C cable 2m', price: 12.99, cost: 3.00, stock: 50, minStock: 10, tax: 18, barcode: '1234567890007', unit: 'piece', active: true },
        { sku: 'ELE-072', name: 'Smart Scale', category: 'electronics', description: 'WiFi enabled smart weighing scale', price: 74.00, cost: 28.00, stock: 3, minStock: 2, tax: 18, barcode: '1234567890008', unit: 'piece', active: true },
        { sku: 'ELE-113', name: 'Headphones Pro', category: 'electronics', description: 'Noise-cancelling wireless headphones', price: 126.00, cost: 50.00, stock: 8, minStock: 2, tax: 18, barcode: '1234567890009', unit: 'piece', active: true },
        { sku: 'ELE-002', name: 'Phone Case', category: 'electronics', description: 'Protective silicone phone case', price: 15.99, cost: 4.00, stock: 45, minStock: 5, tax: 18, barcode: '1234567890010', unit: 'piece', active: true },
        { sku: 'ELE-003', name: 'USB Hub', category: 'electronics', description: '4-port USB 3.0 hub', price: 29.99, cost: 10.00, stock: 20, minStock: 5, tax: 18, barcode: '1234567890011', unit: 'piece', active: true },
        { sku: 'GRO-001', name: 'Whole Wheat Bread', category: 'grocery', description: 'Fresh whole wheat bread loaf', price: 3.99, cost: 1.50, stock: 60, minStock: 20, tax: 5, barcode: '1234567890012', unit: 'piece', active: true },
        { sku: 'GRO-028', name: 'Organic Oil', category: 'grocery', description: 'Premium cold-pressed organic oil', price: 18.50, cost: 8.00, stock: 26, minStock: 5, tax: 5, barcode: '1234567890013', unit: 'liter', active: true },
        { sku: 'GRO-002', name: 'Almond Milk', category: 'grocery', description: '1L unsweetened almond milk', price: 4.49, cost: 1.50, stock: 40, minStock: 10, tax: 5, barcode: '1234567890014', unit: 'liter', active: true },
        { sku: 'GRO-003', name: 'Greek Yogurt', category: 'grocery', description: '500g plain Greek yogurt', price: 6.99, cost: 2.50, stock: 35, minStock: 5, tax: 5, barcode: '1234567890015', unit: 'piece', active: true },
        { sku: 'GRO-004', name: 'Organic Rice', category: 'grocery', description: '2kg bag of organic basmati rice', price: 14.99, cost: 5.00, stock: 50, minStock: 10, tax: 5, barcode: '1234567890016', unit: 'kg', active: true },
        { sku: 'GRO-005', name: 'Honey Jar', category: 'grocery', description: '500ml raw honey jar', price: 12.99, cost: 4.00, stock: 30, minStock: 5, tax: 5, barcode: '1234567890017', unit: 'piece', active: true },
        { sku: 'PHM-001', name: 'Vitamin C Tablets', category: 'pharmacy', description: 'Bottle of 100 vitamin C tablets', price: 8.99, cost: 2.50, stock: 40, minStock: 5, tax: 8, barcode: '1234567890018', unit: 'piece', active: true },
        { sku: 'PHM-021', name: 'Medicines Kit', category: 'pharmacy', description: 'First aid medicine kit with essentials', price: 42.00, cost: 15.00, stock: 15, minStock: 2, tax: 8, barcode: '1234567890019', unit: 'piece', active: true },
        { sku: 'PHM-002', name: 'Pain Relief Gel', category: 'pharmacy', description: '100ml fast-acting pain relief gel', price: 5.99, cost: 1.50, stock: 55, minStock: 10, tax: 8, barcode: '1234567890020', unit: 'piece', active: true },
        { sku: 'HOME-001', name: 'Coffee Maker', category: 'home', description: 'Automatic 12-cup coffee maker', price: 89.99, cost: 35.00, stock: 6, minStock: 1, tax: 18, barcode: '1234567890021', unit: 'piece', active: true },
        { sku: 'HOME-002', name: 'Toaster', category: 'home', description: '2-slice chrome toaster', price: 34.99, cost: 12.00, stock: 12, minStock: 2, tax: 18, barcode: '1234567890022', unit: 'piece', active: true },
        { sku: 'SPORTS-001', name: 'Yoga Mat', category: 'sports', description: '6mm thick non-slip yoga mat', price: 25.99, cost: 8.00, stock: 22, minStock: 3, tax: 12, barcode: '1234567890023', unit: 'piece', active: true },
        { sku: 'SPORTS-002', name: 'Dumbbell Set', category: 'sports', description: '5-20kg adjustable dumbbell set', price: 159.99, cost: 60.00, stock: 4, minStock: 1, tax: 12, barcode: '1234567890024', unit: 'piece', active: true },
      ];
      localStorage.setItem(DB_KEY, JSON.stringify(this.normalizeProducts(seedProducts)));
    }
  }

  static getAllProducts() {
    const data = localStorage.getItem(DB_KEY);
    const products = data ? JSON.parse(data) : [];
    return this.normalizeProducts(Array.isArray(products) ? products : []);
  }

  static addProduct(product) {
    const products = this.getAllProducts();
    const newProduct = {
      ...product,
      id: product.id || product.sku || Date.now().toString(),
      createdAt: new Date().toISOString()
    };
    products.unshift(newProduct);
    localStorage.setItem(DB_KEY, JSON.stringify(products));

    requestBackend('products', 'POST', newProduct)
      .then(remote => {
        if (remote && remote.id) {
          newProduct.id = remote.id;
          localStorage.setItem(DB_KEY, JSON.stringify(products));
        }
      })
      .catch(() => {});

    return newProduct;
  }

  static updateProduct(sku, updates) {
    const products = this.getAllProducts();
    const index = products.findIndex(p => p.sku === sku);
    if (index !== -1) {
      products[index] = { ...products[index], ...updates, updatedAt: new Date().toISOString() };
      localStorage.setItem(DB_KEY, JSON.stringify(products));
      const id = products[index].id;
      if (id) {
        requestBackend('products', 'PUT', products[index], { id }).catch(() => {});
      }
      return products[index];
    }
    return null;
  }

  static deleteProduct(sku) {
    const products = this.getAllProducts();
    const product = products.find(p => p.sku === sku);
    const filtered = products.filter(p => p.sku !== sku);
    localStorage.setItem(DB_KEY, JSON.stringify(filtered));
    if (product && product.id) {
      requestBackend('products', 'DELETE', null, { id: product.id }).catch(() => {});
    }
  }

  static async syncWithBackend() {
    try {
      const remoteProducts = await requestBackend('products');
      if (Array.isArray(remoteProducts)) {
        localStorage.setItem(DB_KEY, JSON.stringify(this.normalizeProducts(remoteProducts)));
      }
    } catch (error) {
      console.warn('Product backend sync failed:', error.message);
    }
  }

  static getProductBySku(sku) {
    const products = this.getAllProducts();
    return products.find(p => p.sku === sku);
  }

  static getProductIdBySku(sku) {
    const product = this.getProductBySku(sku);
    return product ? product.id : null;
  }

  static getProductsByCategory(category) {
    const products = this.getAllProducts();
    if (category === 'all') return products;
    return products.filter(p => p.category === category);
  }

  static getActiveProducts() {
    const products = this.getAllProducts();
    return products.filter(p => p.active);
  }

  static searchProducts(query) {
    const products = this.getAllProducts();
    const normalized = query.trim().toLowerCase();
    if (!normalized) return products;
    return products.filter(p => 
      p.name.toLowerCase().includes(normalized) ||
      p.sku.toLowerCase().includes(normalized) ||
      p.category.toLowerCase().includes(normalized) ||
      (p.barcode && p.barcode.includes(normalized))
    );
  }
}

ProductDB.init();

class SalesDB {
  static normalizeSales(sales) {
    return sales.map(sale => ({
      ...sale,
      id: sale.id || sale.invoiceNumber || `sale-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      createdAt: sale.createdAt || new Date().toISOString(),
      date: sale.date || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
      status: sale.status || 'Paid'
    }));
  }

  static init() {
    if (!localStorage.getItem(SALES_KEY)) {
      const seedSales = [
        {
          invoiceNumber: 'INV-4781',
          customer: 'Sarah Blake',
          date: 'Jun 2',
          total: 210.5,
          status: 'Paid',
          paymentMethod: 'Card',
          items: [
            { sku: 'FSH-002', name: 'Blue T-Shirt', quantity: 2, price: 24.0 },
            { sku: 'GRO-028', name: 'Organic Oil', quantity: 1, price: 18.5 },
            { sku: 'ELE-113', name: 'Headphones Pro', quantity: 1, price: 126.0 }
          ]
        },
        {
          invoiceNumber: 'INV-4775',
          customer: 'David Chen',
          date: 'Jun 1',
          total: 86.2,
          status: 'Paid',
          paymentMethod: 'Cash',
          items: [
            { sku: 'GRO-001', name: 'Whole Wheat Bread', quantity: 3, price: 3.99 },
            { sku: 'ELE-002', name: 'Phone Case', quantity: 1, price: 15.99 }
          ]
        }
      ];
      localStorage.setItem(SALES_KEY, JSON.stringify(this.normalizeSales(seedSales)));
    }
  }

  static getAllSales() {
    const data = localStorage.getItem(SALES_KEY);
    const sales = data ? JSON.parse(data) : [];
    return this.normalizeSales(Array.isArray(sales) ? sales : []);
  }

  static addSale(sale) {
    const sales = this.getAllSales();
    const newSale = {
      id: sale.id || sale.invoiceNumber || Date.now().toString(),
      createdAt: sale.createdAt || new Date().toISOString(),
      ...sale
    };
    sales.unshift(newSale);
    localStorage.setItem(SALES_KEY, JSON.stringify(sales));

    requestBackend('sales', 'POST', newSale)
      .then(remote => {
        if (remote && remote.id) {
          newSale.id = remote.id;
          localStorage.setItem(SALES_KEY, JSON.stringify(sales));
        }
      })
      .catch(() => {});

    return newSale;
  }

  static getSaleByInvoice(invoiceNumber) {
    return this.getAllSales().find(sale => sale.invoiceNumber === invoiceNumber);
  }

  static async syncWithBackend() {
    try {
      const remoteSales = await requestBackend('sales');
      if (Array.isArray(remoteSales)) {
        localStorage.setItem(SALES_KEY, JSON.stringify(this.normalizeSales(remoteSales)));
      }
    } catch (error) {
      console.warn('Sales backend sync failed:', error.message);
    }
  }
}

SalesDB.init();

// ===== CUSTOMIZABLE LISTS (generic CRUD for categories, tables, and any future department) =====
const LIST_DEFINITIONS = {
  categories: {
    label: 'Categories',
    nameHint: 'Internal value (lowercase, e.g. "grocery")',
    fields: [{ key: 'label', label: 'Display label', placeholder: 'e.g. Grocery' }],
    seed: [
      { id: 'cat-grocery', name: 'grocery', label: 'Grocery' },
      { id: 'cat-electronics', name: 'electronics', label: 'Electronics' },
      { id: 'cat-fashion', name: 'fashion', label: 'Fashion' },
      { id: 'cat-pharmacy', name: 'pharmacy', label: 'Pharmacy' },
      { id: 'cat-home', name: 'home', label: 'Home & Kitchen' },
      { id: 'cat-sports', name: 'sports', label: 'Sports & Outdoors' },
      { id: 'cat-books', name: 'books', label: 'Books & Media' }
    ]
  },
  tables: {
    label: 'Tables',
    nameHint: 'Table or order-type name, e.g. "Table 7"',
    fields: [],
    seed: [
      { id: 'tbl-takeaway', name: 'New Take-away', type: 'special' },
      { id: 'tbl-delivery', name: 'New Delivery', type: 'special' },
      { id: 'tbl-1', name: 'Table 1', type: 'table' },
      { id: 'tbl-2', name: 'Table 2', type: 'table' },
      { id: 'tbl-3', name: 'Table 3', type: 'table' },
      { id: 'tbl-4', name: 'Table 4', type: 'table' },
      { id: 'tbl-5', name: 'Table 5', type: 'table' },
      { id: 'tbl-6', name: 'Table 6', type: 'table' }
    ]
  },
  paymentMethods: {
    label: 'Payment Methods',
    nameHint: 'Payment method name, e.g. "Gift Card"',
    fields: [],
    seed: [
      { id: 'pm-cash', name: 'Cash' },
      { id: 'pm-card', name: 'Card' },
      { id: 'pm-upi', name: 'UPI' },
      { id: 'pm-wallet', name: 'Wallet' }
    ]
  },
  units: {
    label: 'Units',
    nameHint: 'Internal value (lowercase, e.g. "box")',
    fields: [{ key: 'label', label: 'Display label', placeholder: 'e.g. Box' }],
    seed: [
      { id: 'unit-piece', name: 'piece', label: 'Piece' },
      { id: 'unit-kg', name: 'kg', label: 'Kilogram' },
      { id: 'unit-liter', name: 'liter', label: 'Liter' },
      { id: 'unit-meter', name: 'meter', label: 'Meter' },
      { id: 'unit-pack', name: 'pack', label: 'Pack' }
    ]
  }
};

function listStorageKey(name) {
  return `simplepos_list_${name}`;
}

class ListsDB {
  static init(name) {
    if (!LIST_DEFINITIONS[name]) return;
    if (!localStorage.getItem(listStorageKey(name))) {
      localStorage.setItem(listStorageKey(name), JSON.stringify(LIST_DEFINITIONS[name].seed));
    }
  }

  static getAll(name) {
    ListsDB.init(name);
    const data = localStorage.getItem(listStorageKey(name));
    const items = data ? JSON.parse(data) : [];
    return Array.isArray(items) ? items : [];
  }

  static add(name, item) {
    const items = ListsDB.getAll(name);
    const newItem = { id: `item-${Date.now()}-${Math.random().toString(36).slice(2)}`, ...item };
    items.push(newItem);
    localStorage.setItem(listStorageKey(name), JSON.stringify(items));

    requestBackend('lists', 'POST', newItem, { list: name })
      .then(remote => {
        if (remote && remote.id) {
          newItem.id = remote.id;
          localStorage.setItem(listStorageKey(name), JSON.stringify(items));
        }
      })
      .catch(() => {});

    return newItem;
  }

  static update(name, id, updates) {
    const items = ListsDB.getAll(name);
    const index = items.findIndex(item => item.id === id);
    if (index === -1) return null;
    items[index] = { ...items[index], ...updates };
    localStorage.setItem(listStorageKey(name), JSON.stringify(items));
    requestBackend('lists', 'PUT', items[index], { list: name, id }).catch(() => {});
    return items[index];
  }

  static remove(name, id) {
    const items = ListsDB.getAll(name).filter(item => item.id !== id);
    localStorage.setItem(listStorageKey(name), JSON.stringify(items));
    requestBackend('lists', 'DELETE', null, { list: name, id }).catch(() => {});
  }

  static async syncWithBackend(name) {
    try {
      const remoteItems = await requestBackend('lists', 'GET', null, { list: name });
      if (Array.isArray(remoteItems) && remoteItems.length > 0) {
        localStorage.setItem(listStorageKey(name), JSON.stringify(remoteItems));
      }
    } catch (error) {
      console.warn(`List backend sync failed for ${name}:`, error.message);
    }
  }
}

Object.keys(LIST_DEFINITIONS).forEach(name => ListsDB.init(name));

// ===== DOM ELEMENTS =====
const helpButton = document.getElementById('helpButton');
const refreshButton = document.getElementById('refreshButton');
const settingsButton = document.getElementById('settingsButton');
const printBillButton = document.getElementById('printBillButton');
const holdBillButton = document.getElementById('holdBillButton');
const saveDraftButton = document.getElementById('saveDraftButton');
const generateInvoiceButton = document.getElementById('generateInvoiceButton');
const orderPanel = document.getElementById('orderPanel');
const cartTable = document.getElementById('cartTable');
const productGrid = document.getElementById('productGrid');
const searchInput = document.getElementById('productSearch');
const paymentButtons = document.querySelectorAll('.payment-options .pill');
const actionButtons = document.querySelectorAll('[data-action]');
const tableSearchInputs = document.querySelectorAll('.table-search');
const addProductForm = document.getElementById('addProductForm');
const formMessage = document.getElementById('formMessage');
const salesTable = document.getElementById('salesTable');
const addSelectedButton = document.getElementById('addSelectedToBill');
const selectedCount = document.getElementById('selectedCount');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
const registerForm = document.getElementById('registerForm');
const registerError = document.getElementById('registerError');
const profilePill = document.querySelector('.profile-pill');

const cart = {};
let selectedPayment = 'Cash';
const selectedProductSkus = new Set(JSON.parse(localStorage.getItem('simplepos_selected_products') || '[]'));
let currentTable = null;

function saveTableCart(table) {
  if (!table) return;
  const items = Object.values(cart).map(i => ({ sku: i.sku, quantity: i.quantity }));
  localStorage.setItem(`simplepos_table_cart_${table}`, JSON.stringify(items));
}

function loadTableCart(table) {
  if (!table) return;
  const raw = localStorage.getItem(`simplepos_table_cart_${table}`);
  if (!raw) return;
  try {
    const items = JSON.parse(raw);
    // clear current cart
    Object.keys(cart).forEach(k => delete cart[k]);
    items.forEach(it => {
      const prod = ProductDB.getProductBySku(it.sku);
      if (prod) {
        cart[it.sku] = { ...prod, quantity: it.quantity };
      }
    });
    renderCart();
  } catch (e) { /* ignore */ }
}

function formatCurrency(value) {
  return `$${value.toFixed(2)}`;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[char]));
}

// dark theme removed — no-op

function showToast(message) {
  const toast = document.createElement('div');
  toast.className = 'toast';
  toast.textContent = message;
  document.body.appendChild(toast);
  setTimeout(() => toast.classList.add('visible'), 10);
  setTimeout(() => toast.classList.remove('visible'), 2500);
  setTimeout(() => document.body.removeChild(toast), 3200);
}

function showFormMessage(message, type = 'success') {
  if (!formMessage) return;
  formMessage.textContent = message;
  formMessage.className = `form-message ${type}`;
  formMessage.style.display = 'block';
  if (type === 'success') {
    setTimeout(() => {
      formMessage.style.display = 'none';
    }, 3000);
  }
}

// ===== PRODUCT RENDERING =====
function renderDynamicProducts() {
  if (!productGrid) return;
  const products = ProductDB.getAllProducts();
  productGrid.innerHTML = '';
  
  products.forEach(product => {
    const card = document.createElement('article');
    card.className = 'product-card';
    card.dataset.sku = product.sku;
    card.dataset.name = product.name;
    card.dataset.price = product.price;
    card.dataset.stock = product.stock;
    card.dataset.category = product.category;
    
    const initials = product.name.split(' ').map(w => w[0]).join('').toUpperCase();
    card.innerHTML = `
      <div class="product-image">${escapeHtml(initials)}</div>
      <div class="product-info">
        <h3>${escapeHtml(product.name)}</h3>
        <p>SKU: ${escapeHtml(product.sku)}</p>
        <div class="product-meta">
          <span>${formatCurrency(product.price)}</span>
          <span>${product.stock} in stock</span>
        </div>
      </div>
      <button class="add-cart-button" style="width: 100%; margin-top: 0.5rem; padding: 0.5rem;">Add</button>
    `;
    productGrid.appendChild(card);
  });
}

function renderDynamicProductTable() {
  const table = document.getElementById('productTable');
  if (!table) return;
  
  const products = ProductDB.getAllProducts();
  let html = `
    <div class="table-row header">
      <span>Select</span>
      <span>Image</span>
      <span>SKU</span>
      <span>Name</span>
      <span>Category</span>
      <span>Price</span>
      <span>Stock</span>
      <span>Status</span>
      <span>Actions</span>
    </div>
  `;

  products.forEach(product => {
    const initials = product.name.split(' ').map(w => w[0]).join('').toUpperCase();
    const stockStatus = product.stock <= product.minStock ? 'warning' : 'success';
    const stockLabel = product.stock <= product.minStock ? 'Low stock' : 'Active';

    const isSelected = selectedProductSkus.has(product.sku);
    html += `
      <div class="table-row${isSelected ? ' selected' : ''}" data-sku="${escapeHtml(product.sku)}">
        <span data-label="Select"><input type="checkbox" class="row-select" data-sku="${escapeHtml(product.sku)}" ${isSelected ? 'checked' : ''} /></span>
        <span data-label="Image">${escapeHtml(initials)}</span>
        <span data-label="SKU">${escapeHtml(product.sku)}</span>
        <span data-label="Name">${escapeHtml(product.name)}</span>
        <span data-label="Category">${escapeHtml(product.category)}</span>
        <span data-label="Price">${formatCurrency(product.price)}</span>
        <span data-label="Stock">${product.stock}</span>
        <span data-label="Status" class="chip ${stockStatus}">${stockLabel}</span>
        <span data-label="Actions" class="row-actions">
          <button type="button" class="text-button edit-product" data-sku="${escapeHtml(product.sku)}">Edit</button>
          <button type="button" class="text-button danger delete-product" data-sku="${escapeHtml(product.sku)}">Delete</button>
        </span>
      </div>
    `;
  });

  table.innerHTML = html;
}

function renderSalesTable() {
  if (!salesTable) return;

  const sales = SalesDB.getAllSales();
  let html = `
    <div class="table-row header">
      <span>Invoice</span>
      <span>Customer</span>
      <span>Date</span>
      <span>Total</span>
      <span>Status</span>
    </div>
  `;

  if (sales.length === 0) {
    html += `
      <div class="table-row empty-state">
        <span class="empty-message">No sales recorded yet. Generate an invoice from POS Billing.</span>
      </div>
    `;
    salesTable.innerHTML = html;
    return;
  }

  sales.forEach(sale => {
    html += `
      <div class="table-row" data-invoice="${escapeHtml(sale.invoiceNumber)}">
        <span data-label="Invoice">${escapeHtml(sale.invoiceNumber)}</span>
        <span data-label="Customer">${escapeHtml(sale.customer)}</span>
        <span data-label="Date">${escapeHtml(sale.date)}</span>
        <span data-label="Total">${formatCurrency(sale.total)}</span>
        <span data-label="Status" class="chip ${sale.status === 'Paid' ? 'success' : sale.status === 'Pending' ? 'warning' : 'danger'}">${sale.status}</span>
      </div>
    `;
  });

  salesTable.innerHTML = html;
}

function updateSummary() {
  const subtotalElement = document.querySelector('[data-summary="subtotal"]');
  const discountElement = document.querySelector('[data-summary="discount"]');
  const taxElement = document.querySelector('[data-summary="tax"]');
  const grandTotalElement = document.querySelector('[data-summary="grandTotal"]');
  const items = Object.values(cart);
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = subtotal * 0.03;
  const tax = (subtotal - discount) * 0.075;
  const grandTotal = Math.max(0, subtotal - discount + tax);

  if (subtotalElement) subtotalElement.textContent = formatCurrency(subtotal);
  if (discountElement) discountElement.textContent = `-${formatCurrency(discount)}`;
  if (taxElement) taxElement.textContent = formatCurrency(tax);
  if (grandTotalElement) grandTotalElement.textContent = formatCurrency(grandTotal);
}

function renderCart() {
  if (!cartTable) return;

  const headerHtml = `
    <div class="cart-row header">
      <span>Item</span>
      <span>Qty</span>
      <span>Total</span>
    </div>
  `;
  let output = headerHtml;
  const items = Object.values(cart);

  if (items.length === 0) {
    output += `
      <div class="cart-row empty-state">
        <span class="empty-message">No items in cart yet. Add products from the left pane.</span>
      </div>
    `;
    cartTable.innerHTML = output;
    updateSummary();
    return;
  }

  items.forEach(item => {
    output += `
      <div class="cart-row" data-sku="${escapeHtml(item.sku)}">
        <div>
          <p class="cart-item-name">${escapeHtml(item.name)}</p>
          <p class="cart-item-meta">${formatCurrency(item.price)} · Stock ${item.stock}</p>
          <div class="cart-row-actions">
            <button class="text-button remove-item" data-sku="${escapeHtml(item.sku)}">Remove</button>
          </div>
        </div>
        <div class="qty-control">
          <button class="qty-button" data-sku="${item.sku}" data-action="decrease">-</button>
          <span>${item.quantity}</span>
          <button class="qty-button" data-sku="${item.sku}" data-action="increase">+</button>
        </div>
        <div>${formatCurrency(item.price * item.quantity)}</div>
      </div>
    `;
  });

  cartTable.innerHTML = output;
  updateSummary();
}

function updateSelectedCount() {
  if (!selectedCount) return;
  selectedCount.textContent = `${selectedProductSkus.size} selected`;
}

function saveSelectedProducts() {
  localStorage.setItem('simplepos_selected_products', JSON.stringify(Array.from(selectedProductSkus)));
}

function addToCart(product, silent = false) {
  const sku = product.sku;
  if (!cart[sku]) {
    cart[sku] = { ...product, quantity: 0 };
  }
  if (cart[sku].quantity < product.stock) {
    cart[sku].quantity += 1;
    if (!silent) showToast(`${product.name} added to cart`);
  } else if (!silent) {
    showToast('Maximum stock reached');
  }
  renderCart();
  if (currentTable) saveTableCart(currentTable);
}

function modifyCartQuantity(sku, action) {
  const item = cart[sku];
  if (!item) return;
  if (action === 'increase' && item.quantity < item.stock) {
    item.quantity += 1;
  }
  if (action === 'decrease') {
    item.quantity -= 1;
  }
  if (item.quantity <= 0) {
    delete cart[sku];
  }
  renderCart();
  if (currentTable) saveTableCart(currentTable);
}

function removeCartItem(sku) {
  delete cart[sku];
  renderCart();
  if (currentTable) saveTableCart(currentTable);
}

function setPaymentMethod(button) {
  paymentButtons.forEach(btn => btn.classList.remove('active'));
  button.classList.add('active');
  selectedPayment = button.textContent.trim();
  showToast(`${selectedPayment} selected`);
}

function renderCategoryTabs() {
  document.querySelectorAll('.category-tabs').forEach(container => {
    const activeButton = container.querySelector('.tab.active');
    const activeFilter = activeButton ? activeButton.dataset.filter : 'all';
    container.querySelectorAll('.tab:not([data-filter="all"])').forEach(btn => btn.remove());
    ListsDB.getAll('categories').forEach(category => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tab' + (category.name === activeFilter ? ' active' : '');
      btn.dataset.filter = category.name;
      btn.textContent = category.label || category.name;
      container.appendChild(btn);
    });
  });
}

function filterProductCards(filter) {
  if (!productGrid) return;
  const cards = productGrid.querySelectorAll('.product-card');
  cards.forEach(card => {
    const category = card.dataset.category.toLowerCase();
    const visible = filter === 'all' || category === filter;
    card.classList.toggle('hidden', !visible);
  });
}

function searchProducts(query) {
  const cards = productGrid ? productGrid.querySelectorAll('.product-card') : [];
  const normalized = query.trim().toLowerCase();
  cards.forEach(card => {
    const name = card.dataset.name.toLowerCase();
    const sku = card.dataset.sku.toLowerCase();
    const category = card.dataset.category.toLowerCase();
    const match = normalized === '' || name.includes(normalized) || sku.includes(normalized) || category.includes(normalized);
    card.classList.toggle('hidden', !match);
  });
}

function createInvoiceNumber() {
  return `INV-${Math.floor(100000 + Math.random() * 900000)}`;
}

function clearCart() {
  Object.keys(cart).forEach(key => delete cart[key]);
  renderCart();
}

function saveSaleFromCart() {
  const items = Object.values(cart);
  if (items.length === 0) {
    showToast('Add items before generating invoice');
    return null;
  }

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = subtotal * 0.03;
  const tax = (subtotal - discount) * 0.075;
  const total = Math.max(0, subtotal - discount + tax);

  const sale = {
    invoiceNumber: createInvoiceNumber(),
    customer: currentTable || 'Walk-in Customer',
    date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
    total,
    status: 'Paid',
    paymentMethod: selectedPayment,
    subtotal,
    discount,
    tax,
    items: items.map(item => ({
      sku: item.sku,
      name: item.name,
      quantity: item.quantity,
      price: item.price,
      total: item.quantity * item.price
    }))
  };

  SalesDB.addSale(sale);

  items.forEach(item => {
    const product = ProductDB.getProductBySku(item.sku);
    if (product) {
      const newStock = Math.max(0, product.stock - item.quantity);
      ProductDB.updateProduct(item.sku, { stock: newStock });
    }
  });

  clearCart();
  if (currentTable) localStorage.removeItem(`simplepos_table_cart_${currentTable}`);
  renderDynamicProducts();
  renderDynamicProductTable();
  renderSalesTable();

  return sale.invoiceNumber;
}

function applyTableSearch(input) {
  const query = input.value.trim().toLowerCase();
  const container = input.closest('.data-panel') || input.closest('.page-intro') || input.closest('.main-panel');
  if (!container) return;
  const rows = container.querySelectorAll('.data-table .table-row');
  rows.forEach(row => {
    if (row.classList.contains('header')) return;
    const text = row.textContent.toLowerCase();
    const visible = query === '' || text.includes(query);
    row.classList.toggle('hidden', !visible);
  });
}

function loadSelectedProductsIntoCart() {
  const selected = JSON.parse(localStorage.getItem('simplepos_selected_products') || '[]');
  if (!Array.isArray(selected) || selected.length === 0) return;

  selected.forEach(sku => {
    const product = ProductDB.getProductBySku(sku);
    if (product) addToCart(product, true);
  });

  if (selected.length > 0) {
    showToast(`${selected.length} selected item(s) loaded into cart`);
  }
  localStorage.removeItem('simplepos_selected_products');
}

function handleButtonAction(button) {
  const action = button.dataset.action;
  if (!action) return;
  switch (action) {
    case 'scan': {
      const container = button.closest('.search-bar');
      const input = container ? container.querySelector('input[type="search"]') : null;
      if (input) {
        input.focus();
        showToast('Ready for barcode scan');
      }
      break;
    }
    case 'help':
      window.location.href = 'settings.html#help';
      break;
    case 'export':
      showToast('Export started');
      break;
    case 'configure-reports':
      window.location.href = 'settings.html';
      break;
    case 'new-order':
      window.location.href = 'pos-billing.html';
      break;
    case 'add-product':
      window.location.href = 'add-product.html';
      break;
    case 'add-stock':
      showToast('Open stock entry workflow');
      break;
    case 'new-customer':
      showToast('Open new customer form');
      break;
    case 'save-draft':
      showToast('Draft saved');
      break;
    case 'print-bill':
      showToast('Print action sent to printer');
      break;
    case 'generate-invoice': {
      const invoice = saveSaleFromCart();
      if (invoice) {
        showToast(`Invoice ${invoice} generated and recorded in Sales`);
      }
      break;
    }
    case 'hold-bill':
      showToast('Bill held successfully');
      break;
    default:
      showToast('Action performed');
      break;
  }
}

if (productGrid) {
  productGrid.addEventListener('click', event => {
    const button = event.target.closest('.add-cart-button');
    if (!button) return;
    const card = button.closest('.product-card');
    if (!card) return;
    addToCart({
      sku: card.dataset.sku,
      name: card.dataset.name,
      price: parseFloat(card.dataset.price),
      stock: parseInt(card.dataset.stock, 10)
    });
  });
}

const productTable = document.getElementById('productTable');
if (productTable) {
  productTable.addEventListener('click', event => {
    const editButton = event.target.closest('.edit-product');
    if (editButton) {
      window.location.href = `add-product.html?sku=${encodeURIComponent(editButton.dataset.sku)}`;
      return;
    }

    const deleteButton = event.target.closest('.delete-product');
    if (deleteButton) {
      const sku = deleteButton.dataset.sku;
      const product = ProductDB.getProductBySku(sku);
      if (!product) return;
      const confirmed = window.confirm(`Delete "${product.name}" (${sku})? This cannot be undone.`);
      if (!confirmed) return;
      ProductDB.deleteProduct(sku);
      selectedProductSkus.delete(sku);
      saveSelectedProducts();
      updateSelectedCount();
      renderDynamicProducts();
      renderDynamicProductTable();
      showToast(`${product.name} deleted`);
    }
  });

  productTable.addEventListener('change', event => {
    const checkbox = event.target.closest('.row-select');
    if (!checkbox) return;
    const sku = checkbox.dataset.sku;
    if (!sku) return;
    if (checkbox.checked) {
      selectedProductSkus.add(sku);
    } else {
      selectedProductSkus.delete(sku);
    }
    saveSelectedProducts();
    updateSelectedCount();
    const row = checkbox.closest('.table-row');
    if (row) {
      row.classList.toggle('selected', checkbox.checked);
    }
  });
}

if (addSelectedButton) {
  addSelectedButton.addEventListener('click', () => {
    const selectedItems = Array.from(selectedProductSkus);
    if (selectedItems.length === 0) {
      showToast('Select item(s) first');
      return;
    }
    localStorage.setItem('simplepos_selected_products', JSON.stringify(selectedItems));
    window.location.href = 'pos-billing.html';
  });
}

// Table card behavior: open dedicated billing page for the table.
// Adding/removing tables is a customization action and lives only on the Manage Lists (Settings) page.
document.addEventListener('click', event => {
  const card = event.target.closest('.table-card');
  if (!card) return;
  const tableName = card.dataset.tableName;
  if (tableName) {
    window.location.href = `table.html?table=${encodeURIComponent(tableName)}`;
  }
});

function renderTableCards() {
  const container = document.getElementById('tableCardGrid');
  if (!container) return;
  const tables = ListsDB.getAll('tables');
  container.innerHTML = tables.map(item => `
    <article class="table-card" data-table-id="${escapeHtml(item.id)}" data-table-name="${escapeHtml(item.name)}">
      <span class="table-card-name">${escapeHtml(item.name)}</span>
    </article>
  `).join('');
}

if (cartTable) {
  cartTable.addEventListener('click', event => {
    const qtyButton = event.target.closest('.qty-button');
    if (qtyButton) {
      modifyCartQuantity(qtyButton.dataset.sku, qtyButton.dataset.action);
      return;
    }

    const removeButton = event.target.closest('.remove-item');
    if (removeButton) {
      removeCartItem(removeButton.dataset.sku);
    }
  });
}

if (salesTable) {
  salesTable.addEventListener('click', event => {
    const row = event.target.closest('.table-row[data-invoice]');
    if (!row) return;
    const invoice = row.dataset.invoice;
    const sale = SalesDB.getSaleByInvoice(invoice);
    if (!sale) return;
    showToast(`Invoice ${sale.invoiceNumber} • ${sale.customer} • ${formatCurrency(sale.total)} • ${sale.status}`);
  });
}

if (searchInput) {
  searchInput.addEventListener('input', event => {
    searchProducts(event.target.value);
  });
}

if (tableSearchInputs) {
  tableSearchInputs.forEach(input => {
    input.addEventListener('input', () => applyTableSearch(input));
  });
}

document.addEventListener('click', event => {
  const button = event.target.closest('.category-tabs .tab');
  if (!button) return;
  const container = button.closest('.category-tabs');
  container.querySelectorAll('.tab').forEach(btn => btn.classList.remove('active'));
  button.classList.add('active');
  const filter = button.dataset.filter ? button.dataset.filter.toLowerCase() : 'all';
  filterProductCards(filter);
});

if (paymentButtons) {
  paymentButtons.forEach(button => {
    button.addEventListener('click', () => setPaymentMethod(button));
  });
}

// Sidebar navigation: mark active link and open the group containing the current page
function initSidebarNav() {
  const currentPage = getCurrentPage();
  const settingsPages = ['settings.html', 'settings-business.html', 'settings-billing.html', 'settings-roles.html', 'settings-integrations.html', 'audit-logs.html', 'manage-lists.html'];

  document.querySelectorAll('.sidebar-nav [data-nav]').forEach(link => {
    link.classList.toggle('active', link.dataset.nav === currentPage);
  });

  document.querySelectorAll('.nav-group').forEach(group => {
    const toggle = group.querySelector('.nav-group-toggle');
    const isCurrentGroup = group.dataset.navGroup === 'settings' && settingsPages.includes(currentPage);

    if (isCurrentGroup) {
      group.classList.add('open');
      if (toggle) toggle.classList.add('active');
    }

    if (toggle) {
      toggle.addEventListener('click', () => {
        group.classList.toggle('open');
      });
    }
  });
}

initSidebarNav();

// Mobile nav drawer. Injects the ☰ toggle into any page's topbar that's
// missing one (so every page gets working mobile navigation without
// hand-editing markup everywhere), then drives the sidebar as an
// off-canvas drawer below the 1024px breakpoint - see .sidebar-open /
// .sidebar-backdrop in styles.css. Above 1024px these classes are inert
// (the sidebar is a normal fixed column there).
function ensureMobileNavToggle() {
  const topbarLeft = document.querySelector('.topbar-left');
  if (!topbarLeft || topbarLeft.querySelector('.mobile-nav-toggle')) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'icon-button outline mobile-nav-toggle';
  button.setAttribute('aria-label', 'Toggle navigation menu');
  button.textContent = '☰';
  topbarLeft.insertBefore(button, topbarLeft.firstChild);
}

ensureMobileNavToggle();

function closeSidebar() {
  const shell = document.querySelector('.app-shell');
  if (shell) shell.classList.remove('sidebar-open');
}

function toggleSidebar() {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;
  shell.classList.toggle('sidebar-open');
}

const appShellForNav = document.querySelector('.app-shell');
if (appShellForNav) {
  let sidebarBackdrop = appShellForNav.querySelector('.sidebar-backdrop');
  if (!sidebarBackdrop) {
    sidebarBackdrop = document.createElement('div');
    sidebarBackdrop.className = 'sidebar-backdrop';
    appShellForNav.appendChild(sidebarBackdrop);
  }
  sidebarBackdrop.addEventListener('click', closeSidebar);

  document.querySelectorAll('.mobile-nav-toggle').forEach(btn => {
    btn.addEventListener('click', toggleSidebar);
  });

  // Closing the drawer after picking a destination keeps it from staying
  // open when the next page loads.
  document.querySelectorAll('.sidebar-nav a').forEach(link => {
    link.addEventListener('click', closeSidebar);
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') closeSidebar();
  });
}

// Dashboard rendering (safe: only updates when elements exist)
function getSaleDateString(sale) {
  if (sale.date) return sale.date;
  if (sale.createdAt) return new Date(sale.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return '';
}

function renderDashboard() {
  const totalSalesAmountEl = document.getElementById('totalSalesAmount');
  const totalBillsTodayEl = document.getElementById('totalBillsToday');
  const totalBillsYesterdayEl = document.getElementById('totalBillsYesterday');
  const newCustomersCountEl = document.getElementById('newCustomersCount');
  const recentSalesList = document.getElementById('recentSalesList');
  const paymentCash = document.getElementById('paymentCash');
  const paymentCard = document.getElementById('paymentCard');
  const paymentOther = document.getElementById('paymentOther');

  if (!totalSalesAmountEl) return; // dashboard not present

  const sales = SalesDB.getAllSales();

  const todayStr = new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const yesterday = new Date(); yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayStr = yesterday.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

  const billsToday = sales.filter(s => getSaleDateString(s) === todayStr).length;
  const billsYesterday = sales.filter(s => getSaleDateString(s) === yesterdayStr).length;

  // build recent list according to current filter/sort
  const filterMode = document.getElementById('dashboardFilterToday')?.classList.contains('active') ? 'today'
    : document.getElementById('dashboardFilterYesterday')?.classList.contains('active') ? 'yesterday' : 'all';

  let dashboardSales = sales.slice();
  if (filterMode === 'today') dashboardSales = dashboardSales.filter(s => getSaleDateString(s) === todayStr);
  else if (filterMode === 'yesterday') dashboardSales = dashboardSales.filter(s => getSaleDateString(s) === yesterdayStr);

  const sortSelect = document.getElementById('dashboardSort');
  const sortMode = sortSelect ? sortSelect.value : 'newest';
  if (sortMode === 'amount_desc') dashboardSales.sort((a, b) => (b.total || 0) - (a.total || 0));
  else if (sortMode === 'amount_asc') dashboardSales.sort((a, b) => (a.total || 0) - (b.total || 0));
  else dashboardSales.sort((a, b) => (new Date(b.createdAt || 0)) - (new Date(a.createdAt || 0)));

  // compute totals from filtered dashboardSales
  const totalSales = dashboardSales.reduce((s, v) => s + (v.total || 0), 0);
  const uniqueCustomers = new Set(dashboardSales.map(s => s.customer || '').filter(Boolean));
  const payments = { Cash: 0, Card: 0, Other: 0 };
  dashboardSales.forEach(s => {
    const method = (s.paymentMethod || 'Other');
    if (method.toLowerCase().includes('cash')) payments.Cash += (s.total || 0);
    else if (method.toLowerCase().includes('card')) payments.Card += (s.total || 0);
    else payments.Other += (s.total || 0);
  });

  totalSalesAmountEl.textContent = formatCurrency(totalSales);
  totalBillsTodayEl.textContent = billsToday;
  totalBillsYesterdayEl.textContent = billsYesterday;
  newCustomersCountEl.textContent = uniqueCustomers.size;

  if (recentSalesList) {
    recentSalesList.innerHTML = '';
    dashboardSales.slice(0, 10).forEach(s => {
      const div = document.createElement('div');
      div.style.display = 'flex';
      div.style.justifyContent = 'space-between';
      div.style.padding = '8px 0';
      div.innerHTML = `<span>${escapeHtml(s.invoiceNumber || '')} • ${escapeHtml(s.customer || 'Walk-in')}</span><strong>${formatCurrency(s.total || 0)}</strong>`;
      recentSalesList.appendChild(div);
    });
  }

  if (paymentCash) paymentCash.textContent = formatCurrency(payments.Cash);
  if (paymentCard) paymentCard.textContent = formatCurrency(payments.Card);
  if (paymentOther) paymentOther.textContent = formatCurrency(payments.Other);
}

// Dashboard filter & sort controls wiring
function setActiveFilterButton(id) {
  ['dashboardFilterToday','dashboardFilterYesterday','dashboardFilterAll'].forEach(btnId => {
    const el = document.getElementById(btnId);
    if (!el) return;
    if (btnId === id) el.classList.add('active'); else el.classList.remove('active');
  });
}

const dfToday = document.getElementById('dashboardFilterToday');
const dfYesterday = document.getElementById('dashboardFilterYesterday');
const dfAll = document.getElementById('dashboardFilterAll');
const dSort = document.getElementById('dashboardSort');

if (dfToday) {
  setActiveFilterButton('dashboardFilterToday');
  dfToday.addEventListener('click', () => { setActiveFilterButton('dashboardFilterToday'); renderDashboard(); });
}
if (dfYesterday) {
  dfYesterday.addEventListener('click', () => { setActiveFilterButton('dashboardFilterYesterday'); renderDashboard(); });
}
if (dfAll) {
  dfAll.addEventListener('click', () => { setActiveFilterButton('dashboardFilterAll'); renderDashboard(); });
}
if (dSort) {
  dSort.addEventListener('change', () => renderDashboard());
}

if (helpButton) {
  helpButton.addEventListener('click', () => {
    window.location.href = 'settings.html#help';
  });
}

if (refreshButton) {
  refreshButton.addEventListener('click', () => {
    location.reload();
  });
}

if (settingsButton) {
  settingsButton.addEventListener('click', () => {
    window.location.href = 'settings.html';
  });
}

if (profilePill) {
  profilePill.addEventListener('click', () => {
    logout();
  });
}

if (loginForm) {
  loginForm.addEventListener('submit', async event => {
    event.preventDefault();
    const username = document.getElementById('username')?.value.trim();
    const password = document.getElementById('password')?.value || '';

    if (loginError) {
      loginError.style.display = 'none';
    }

    try {
      const result = await requestBackend('auth', 'POST', { action: 'login', username, password });
      clearAllTenantData(); // wipe any stale cache from a previous tenant's session before writing the new one
      setCurrentUser(result.user);
      window.location.href = 'index.html';
    } catch (error) {
      if (loginError) {
        loginError.textContent = 'Invalid username or password';
        loginError.style.display = 'block';
      }
    }
  });
}

if (registerForm) {
  registerForm.addEventListener('submit', async event => {
    event.preventDefault();
    const businessName = document.getElementById('businessName')?.value.trim();
    const displayName = document.getElementById('displayName')?.value.trim();
    const username = document.getElementById('username')?.value.trim();
    const password = document.getElementById('password')?.value || '';
    const confirmPassword = document.getElementById('confirmPassword')?.value || '';

    if (registerError) {
      registerError.style.display = 'none';
    }

    if (password !== confirmPassword) {
      if (registerError) {
        registerError.textContent = 'Passwords do not match';
        registerError.style.display = 'block';
      }
      return;
    }

    try {
      const result = await requestBackend('auth', 'POST', {
        action: 'register',
        businessName,
        displayName,
        username,
        password,
      });
      clearAllTenantData(); // wipe any stale cache before writing the new tenant's session
      setCurrentUser(result.user);
      window.location.href = 'index.html';
    } catch (error) {
      if (registerError) {
        registerError.textContent = error.message.includes('already taken')
          ? `Username '${username}' is already taken`
          : 'Could not create account. Please check your details and try again.';
        registerError.style.display = 'block';
      }
    }
  });
}

if (printBillButton) {
  printBillButton.addEventListener('click', () => showToast('Print action sent to printer'));
}

if (holdBillButton) {
  holdBillButton.addEventListener('click', () => showToast('Bill held successfully'));
}

if (saveDraftButton) {
  saveDraftButton.addEventListener('click', () => showToast('Draft saved'));
}

if (generateInvoiceButton) {
  generateInvoiceButton.addEventListener('click', () => {
    const invoice = saveSaleFromCart();
    if (invoice) {
      showToast(`Invoice ${invoice} generated and recorded in Sales`);
      if (orderPanel) {
        orderPanel.classList.add('hidden');
      }
      if (currentTable) {
        localStorage.removeItem(`simplepos_table_cart_${currentTable}`);
        document.querySelectorAll('.table-card').forEach(c => c.classList.remove('active'));
        currentTable = null;
      }
    }
  });
}

if (actionButtons) {
  actionButtons.forEach(button => {
    const action = button.dataset.action;
    if (!action) return;
    button.addEventListener('click', event => {
      event.preventDefault();
      handleButtonAction(button);
    });
  });
}

// ===== ADD / EDIT PRODUCT FORM HANDLER =====
function populateSelectFromList(select, listName, placeholderLabel) {
  if (!select) return;
  const currentValue = select.value;
  const items = ListsDB.getAll(listName);
  const placeholder = placeholderLabel ? `<option value="">${escapeHtml(placeholderLabel)}</option>` : '';
  select.innerHTML = placeholder + items
    .map(item => `<option value="${escapeHtml(item.name)}">${escapeHtml(item.label || item.name)}</option>`)
    .join('');
  if (currentValue) select.value = currentValue;
}

function renderCategoryOptions() {
  populateSelectFromList(document.getElementById('productCategory'), 'categories', 'Select a category');
}

function renderUnitOptions() {
  populateSelectFromList(document.getElementById('productUnit'), 'units', null);
}

function initProductFormEditMode() {
  if (!addProductForm) return;

  const params = new URLSearchParams(window.location.search);
  const sku = params.get('sku');
  if (!sku) return;

  const product = ProductDB.getProductBySku(sku);
  if (!product) {
    showToast('Product not found');
    window.location.href = 'products.html';
    return;
  }

  document.getElementById('editingSku').value = product.sku;
  document.getElementById('productName').value = product.name || '';
  const skuInput = document.getElementById('productSku');
  skuInput.value = product.sku || '';
  skuInput.readOnly = true;
  document.getElementById('productCategory').value = product.category || '';
  document.getElementById('productDescription').value = product.description || '';
  document.getElementById('productPrice').value = product.price ?? '';
  document.getElementById('productCost').value = product.cost ?? '';
  document.getElementById('productStock').value = product.stock ?? '';
  document.getElementById('productMinStock').value = product.minStock ?? '';
  document.getElementById('productTax').value = product.tax ?? '';
  document.getElementById('productBarcode').value = product.barcode || '';
  document.getElementById('productUnit').value = product.unit || '';
  document.getElementById('productActive').checked = product.active !== false;

  const heading = document.getElementById('formHeading');
  if (heading) heading.textContent = 'Edit Product';
  const submitButton = document.getElementById('submitProductButton');
  if (submitButton) submitButton.textContent = 'Save Changes';
}

if (addProductForm) {
  addProductForm.addEventListener('submit', event => {
    event.preventDefault();

    const editingSku = document.getElementById('editingSku').value;

    const formData = {
      sku: document.getElementById('productSku').value.trim().toUpperCase(),
      name: document.getElementById('productName').value.trim(),
      category: document.getElementById('productCategory').value,
      description: document.getElementById('productDescription').value.trim(),
      price: parseFloat(document.getElementById('productPrice').value),
      cost: parseFloat(document.getElementById('productCost').value) || 0,
      stock: parseInt(document.getElementById('productStock').value, 10),
      minStock: parseInt(document.getElementById('productMinStock').value, 10) || 5,
      tax: parseFloat(document.getElementById('productTax').value),
      barcode: document.getElementById('productBarcode').value.trim(),
      unit: document.getElementById('productUnit').value,
      active: document.getElementById('productActive').checked
    };

    // Validation
    if (!formData.sku || !formData.name || !formData.category || !formData.price) {
      showFormMessage('Please fill in all required fields', 'error');
      return;
    }

    if (editingSku) {
      ProductDB.updateProduct(editingSku, formData);
      showFormMessage('Product updated successfully! Redirecting...', 'success');
    } else {
      // Check for duplicate SKU
      if (ProductDB.getProductBySku(formData.sku)) {
        showFormMessage('SKU already exists. Please use a different SKU.', 'error');
        return;
      }
      ProductDB.addProduct(formData);
      showFormMessage('Product added successfully! Redirecting...', 'success');
      addProductForm.reset();
    }

    // Redirect after 1.5 seconds
    setTimeout(() => {
      window.location.href = 'products.html';
    }, 1500);
  });

  renderCategoryOptions();
  renderUnitOptions();
  initProductFormEditMode();
}

// ===== MANAGE LISTS PAGE (generic add/delete UI for any customizable list) =====
function slugify(value) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function getActiveListName() {
  const params = new URLSearchParams(window.location.search);
  const requested = params.get('list');
  return LIST_DEFINITIONS[requested] ? requested : Object.keys(LIST_DEFINITIONS)[0];
}

function renderManageListsTabs(activeName) {
  const container = document.getElementById('listTabs');
  if (!container) return;
  container.innerHTML = Object.keys(LIST_DEFINITIONS).map(name => {
    const isActive = name === activeName;
    return `<a class="tab${isActive ? ' active' : ''}" href="manage-lists.html?list=${encodeURIComponent(name)}">${escapeHtml(LIST_DEFINITIONS[name].label)}</a>`;
  }).join('');
}

function renderManageListsItems(activeName) {
  const container = document.getElementById('listItemsTable');
  if (!container) return;
  const definition = LIST_DEFINITIONS[activeName];
  const items = ListsDB.getAll(activeName);
  const extraHeaders = definition.fields.map(field => `<span>${escapeHtml(field.label)}</span>`).join('');

  let html = `<div class="table-row header"><span>Name</span>${extraHeaders}<span>Actions</span></div>`;

  if (items.length === 0) {
    html += `<div class="table-row empty-state"><span class="empty-message">No items yet. Add one below.</span></div>`;
  } else {
    items.forEach(item => {
      const extraCells = definition.fields.map(field => `<span data-label="${escapeHtml(field.label)}">${escapeHtml(item[field.key] || '')}</span>`).join('');
      html += `
        <div class="table-row" data-id="${escapeHtml(item.id)}">
          <span data-label="Name">${escapeHtml(item.name)}</span>
          ${extraCells}
          <span data-label="Actions" class="row-actions">
            <button type="button" class="text-button rename-list-item" data-id="${escapeHtml(item.id)}">Rename</button>
            <button type="button" class="text-button danger delete-list-item" data-id="${escapeHtml(item.id)}">Delete</button>
          </span>
        </div>
      `;
    });
  }

  container.innerHTML = html;
}

function renderManageListsForm(activeName) {
  const definition = LIST_DEFINITIONS[activeName];
  const heading = document.getElementById('listHeading');
  if (heading) heading.textContent = definition.label;
  const hint = document.getElementById('listHint');
  if (hint) hint.textContent = definition.nameHint || '';

  const extraFieldsContainer = document.getElementById('addItemExtraFields');
  if (extraFieldsContainer) {
    extraFieldsContainer.innerHTML = definition.fields.map(field => `
      <div class="form-group">
        <label for="newItem_${field.key}">${escapeHtml(field.label)}</label>
        <input type="text" id="newItem_${field.key}" data-field-key="${escapeHtml(field.key)}" placeholder="${escapeHtml(field.placeholder || '')}" />
      </div>
    `).join('');
  }
}

function renderManageListsPage() {
  if (!document.getElementById('listTabs')) return;
  const activeName = getActiveListName();
  renderManageListsTabs(activeName);
  renderManageListsForm(activeName);
  renderManageListsItems(activeName);
}

const addListItemForm = document.getElementById('addListItemForm');
if (addListItemForm) {
  addListItemForm.addEventListener('submit', event => {
    event.preventDefault();
    const activeName = getActiveListName();
    const definition = LIST_DEFINITIONS[activeName];
    const nameInput = document.getElementById('newItemName');
    const rawName = nameInput.value.trim();
    if (!rawName) return;

    const payload = { name: definition.fields.length ? slugify(rawName) || rawName : rawName };
    definition.fields.forEach(field => {
      const input = document.getElementById(`newItem_${field.key}`);
      const value = input && input.value.trim() ? input.value.trim() : rawName;
      payload[field.key] = value;
    });

    ListsDB.add(activeName, payload);
    addListItemForm.reset();
    renderManageListsItems(activeName);
    showToast(`${rawName} added to ${definition.label}`);
  });
}

const listItemsTable = document.getElementById('listItemsTable');
if (listItemsTable) {
  listItemsTable.addEventListener('click', event => {
    const activeName = getActiveListName();

    const deleteButton = event.target.closest('.delete-list-item');
    if (deleteButton) {
      const id = deleteButton.dataset.id;
      const row = deleteButton.closest('.table-row');
      const label = row ? row.querySelector('span').textContent : 'this item';
      if (window.confirm(`Delete "${label}"? This cannot be undone.`)) {
        ListsDB.remove(activeName, id);
        renderManageListsItems(activeName);
        showToast(`${label} deleted`);
      }
      return;
    }

    const renameButton = event.target.closest('.rename-list-item');
    if (renameButton) {
      const id = renameButton.dataset.id;
      const items = ListsDB.getAll(activeName);
      const item = items.find(entry => entry.id === id);
      if (!item) return;
      const newName = window.prompt('New name:', item.name);
      if (!newName || !newName.trim()) return;
      const definition = LIST_DEFINITIONS[activeName];
      const updates = { name: definition.fields.length ? slugify(newName) || newName : newName.trim() };
      definition.fields.forEach(field => {
        if (field.key === 'label') updates.label = newName.trim();
      });
      ListsDB.update(activeName, id, updates);
      renderManageListsItems(activeName);
    }
  });
}

renderManageListsPage();

// Business settings form handler
const businessForm = document.getElementById('businessForm');
if (businessForm) {
  businessForm.addEventListener('submit', event => {
    event.preventDefault();
    const data = {
      name: document.getElementById('bizName')?.value || '',
      address: document.getElementById('bizAddress')?.value || '',
      phone: document.getElementById('bizPhone')?.value || ''
    };
    localStorage.setItem('simplepos_business', JSON.stringify(data));
    showToast('Business info saved');
    setTimeout(() => { window.location.href = 'settings.html'; }, 800);
  });
}

renderCart();
renderDynamicProducts();
renderDynamicProductTable();
renderSalesTable();
renderCategoryOptions();
renderCategoryTabs();
renderTableCards();
updateSelectedCount();
if (cartTable) {
  loadSelectedProductsIntoCart();
}

setUserProfile();

async function syncBackendData() {
  await Promise.all([
    ProductDB.syncWithBackend(),
    SalesDB.syncWithBackend(),
    ...Object.keys(LIST_DEFINITIONS).map(name => ListsDB.syncWithBackend(name))
  ]);
  renderDynamicProducts();
  renderDynamicProductTable();
  renderSalesTable();
  renderCategoryOptions();
  renderCategoryTabs();
  renderTableCards();
}

syncBackendData();

// Render dashboard stats when present
renderDashboard();
