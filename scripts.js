// ===== DATABASE LAYER =====
const DB_KEY = 'simplepos_products';
const SALES_KEY = 'simplepos_sales';
const API_BASE = 'http://localhost:8000/api';
const AUTH_KEY = 'simplepos_auth';
const AUTH_USER_KEY = 'simplepos_user';
const PUBLIC_PAGES = ['login.html'];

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

function logout() {
  localStorage.removeItem(AUTH_KEY);
  localStorage.removeItem(AUTH_USER_KEY);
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

  const options = { method, headers: { 'Content-Type': 'application/json' } };
  if (body !== null) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url.toString(), options);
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
const tabButtons = document.querySelectorAll('.tab');
const addProductForm = document.getElementById('addProductForm');
const formMessage = document.getElementById('formMessage');
const salesTable = document.getElementById('salesTable');
const addSelectedButton = document.getElementById('addSelectedToBill');
const selectedCount = document.getElementById('selectedCount');
const loginForm = document.getElementById('loginForm');
const loginError = document.getElementById('loginError');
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
      <div class="product-image">${initials}</div>
      <div class="product-info">
        <h3>${product.name}</h3>
        <p>SKU: ${product.sku}</p>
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
    </div>
  `;
  
  products.forEach(product => {
    const initials = product.name.split(' ').map(w => w[0]).join('').toUpperCase();
    const stockStatus = product.stock <= product.minStock ? 'warning' : 'success';
    const stockLabel = product.stock <= product.minStock ? 'Low stock' : 'Active';
    
    const isSelected = selectedProductSkus.has(product.sku);
    html += `
      <div class="table-row${isSelected ? ' selected' : ''}" data-sku="${product.sku}">
        <span><input type="checkbox" class="row-select" data-sku="${product.sku}" ${isSelected ? 'checked' : ''} /></span>
        <span>${initials}</span>
        <span>${product.sku}</span>
        <span>${product.name}</span>
        <span>${product.category}</span>
        <span>${formatCurrency(product.price)}</span>
        <span>${product.stock}</span>
        <span class="chip ${stockStatus}">${stockLabel}</span>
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
      <div class="table-row" data-invoice="${sale.invoiceNumber}">
        <span>${sale.invoiceNumber}</span>
        <span>${sale.customer}</span>
        <span>${sale.date}</span>
        <span>${formatCurrency(sale.total)}</span>
        <span class="chip ${sale.status === 'Paid' ? 'success' : sale.status === 'Pending' ? 'warning' : 'danger'}">${sale.status}</span>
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
      <div class="cart-row" data-sku="${item.sku}">
        <div>
          <p class="cart-item-name">${item.name}</p>
          <p class="cart-item-meta">${formatCurrency(item.price)} · Stock ${item.stock}</p>
          <div class="cart-row-actions">
            <button class="text-button remove-item" data-sku="${item.sku}">Remove</button>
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

// Table card behavior: open dedicated billing page for the table
const tableCards = document.querySelectorAll('.table-card');
if (tableCards) {
  tableCards.forEach(card => {
    card.addEventListener('click', () => {
      const tableName = card.textContent.trim();
      // navigate to table-specific billing page
      window.location.href = `table.html?table=${encodeURIComponent(tableName)}`;
    });
  });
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

if (tabButtons) {
  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      tabButtons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');
      const filter = button.dataset.filter ? button.dataset.filter.toLowerCase() : 'all';
      filterProductCards(filter);
    });
  });
}

if (paymentButtons) {
  paymentButtons.forEach(button => {
    button.addEventListener('click', () => setPaymentMethod(button));
  });
}

// Sidebar toggle (collapse / expand)
function toggleSidebar() {
  const shell = document.querySelector('.app-shell');
  if (!shell) return;
  shell.classList.toggle('sidebar-collapsed');
}

const menuToggles = document.querySelectorAll('.icon-button.outline');
if (menuToggles) {
  menuToggles.forEach(btn => {
    btn.addEventListener('click', () => {
      toggleSidebar();
    });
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
      div.innerHTML = `<span>${s.invoiceNumber || ''} • ${s.customer || 'Walk-in'}</span><strong>${formatCurrency(s.total || 0)}</strong>`;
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
  loginForm.addEventListener('submit', event => {
    event.preventDefault();
    const username = document.getElementById('username')?.value.trim();
    const password = document.getElementById('password')?.value || '';

    if (username === 'admin' && password === 'admin123') {
      setCurrentUser({ name: 'Admin User', username });
      window.location.href = 'index.html';
      return;
    }

    if (loginError) {
      loginError.textContent = 'Invalid username or password';
      loginError.style.display = 'block';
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
        tableCards.forEach(c => c.classList.remove('active'));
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

// ===== ADD PRODUCT FORM HANDLER =====
if (addProductForm) {
  addProductForm.addEventListener('submit', event => {
    event.preventDefault();
    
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

    // Check for duplicate SKU
    if (ProductDB.getProductBySku(formData.sku)) {
      showFormMessage('SKU already exists. Please use a different SKU.', 'error');
      return;
    }

    // Add product to database
    ProductDB.addProduct(formData);
    showFormMessage('Product added successfully! Redirecting...', 'success');
    
    // Reset form
    addProductForm.reset();
    
    // Redirect after 1.5 seconds
    setTimeout(() => {
      window.location.href = 'products.html';
    }, 1500);
  });
}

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
updateSelectedCount();
if (cartTable) {
  loadSelectedProductsIntoCart();
}

setUserProfile();

async function syncBackendData() {
  await Promise.all([ProductDB.syncWithBackend(), SalesDB.syncWithBackend()]);
  renderDynamicProducts();
  renderDynamicProductTable();
  renderSalesTable();
}

syncBackendData();

// Render dashboard stats when present
renderDashboard();
