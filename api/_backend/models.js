// Data access for every resource except sales/reports (see sales.js).
// Every query on tenant data is scoped by tenantId, which only ever comes
// from the verified session — never from the client.
'use strict';

const { q, one, tx } = require('./db');
const { fail, nowIn, validTz, str, bool, id } = require('./lib');

// ================================================================ settings
const SETTINGS_DEFAULTS = {
  businessName: '',
  address: '',
  phone: '',
  email: '',
  taxId: '',
  taxLabel: 'GST',
  currency: 'USD',
  locale: 'en-US',
  timezone: 'UTC',
  invoicePrefix: 'INV-',
  receiptHeader: '',
  receiptFooter: 'Thank you for your visit!',
  receiptWidth: '80',
  showTaxBreakdown: true,
  pricesIncludeTax: false,
  roundTotals: false,
  enableTables: true,
  orderTypes: ['counter', 'dine-in', 'takeaway', 'delivery'],
  defaultOrderType: 'counter',
  loyaltyEnabled: true,
  loyaltyPointsPer100: 1,
  askCustomer: false,
  autoPrint: false,
  allowOversell: true,
};

const Settings = {
  async get(tenantId, run = q) {
    const row = (await run('SELECT data, invoice_seq FROM tenant_settings WHERE tenant_id = ?', [tenantId]))[0];
    const data = row ? row.data || {} : {};
    const out = { ...SETTINGS_DEFAULTS };
    for (const k of Object.keys(SETTINGS_DEFAULTS)) if (k in data) out[k] = data[k];
    out.invoiceSeq = row ? row.invoice_seq : 0;
    return out;
  },
  sanitize(input = {}) {
    const clean = {};
    for (const [k, def] of Object.entries(SETTINGS_DEFAULTS)) {
      if (!(k in input)) continue;
      const v = input[k];
      if (typeof def === 'boolean') clean[k] = bool(v);
      else if (Array.isArray(def)) clean[k] = (Array.isArray(v) ? v : []).map(String).filter(Boolean);
      else if (typeof def === 'number') clean[k] = Math.max(0, Math.floor(Number(v) || 0));
      else clean[k] = str(v);
    }
    if ('timezone' in clean && !validTz(clean.timezone)) delete clean.timezone;
    if ('receiptWidth' in clean && !['58', '80', 'a4'].includes(clean.receiptWidth)) clean.receiptWidth = '80';
    if ('currency' in clean) clean.currency = clean.currency.toUpperCase().slice(0, 3) || 'USD';
    return clean;
  },
  async update(tenantId, changes, run = q) {
    const current = await Settings.get(tenantId, run);
    delete current.invoiceSeq;
    const merged = { ...current, ...Settings.sanitize(changes) };
    await run(
      `INSERT INTO tenant_settings (tenant_id, data) VALUES (?, ?::jsonb)
       ON CONFLICT (tenant_id) DO UPDATE SET data = EXCLUDED.data, updated_at = NOW()`,
      [tenantId, JSON.stringify(merged)]
    );
    // Keep the tenants row (operator console, session time zone) in sync.
    await run('UPDATE tenants SET name = ?, currency = ?, timezone = ? WHERE id = ?', [merged.businessName || 'My Business', merged.currency, merged.timezone, tenantId]);
    return Settings.get(tenantId, run);
  },
  // Reserves the next invoice number; call inside the sale's transaction.
  async nextInvoiceNumber(run, tenantId, prefix) {
    await run(`INSERT INTO tenant_settings (tenant_id, data) VALUES (?, '{}'::jsonb) ON CONFLICT (tenant_id) DO NOTHING`, [tenantId]);
    const row = (await run('UPDATE tenant_settings SET invoice_seq = invoice_seq + 1 WHERE tenant_id = ? RETURNING invoice_seq', [tenantId]))[0];
    return prefix + String(row.invoice_seq).padStart(5, '0');
  },
};

// ================================================================ tenants
const DEFAULT_LISTS = {
  categories: [{ name: 'general', label: 'General', color: '#0F766E' }],
  tables: ['Table 1', 'Table 2', 'Table 3', 'Table 4', 'Table 5', 'Table 6'].map((n) => ({ name: n, label: 'Main', type: 'table' })),
  paymentMethods: [{ name: 'Cash' }, { name: 'Card' }, { name: 'UPI' }],
  units: [
    { name: 'piece', label: 'Piece' },
    { name: 'kg', label: 'Kilogram' },
    { name: 'g', label: 'Gram' },
    { name: 'liter', label: 'Liter' },
    { name: 'ml', label: 'Millilitre' },
    { name: 'pack', label: 'Pack' },
    { name: 'box', label: 'Box' },
  ],
};
const LOCALES = { INR: 'en-IN', USD: 'en-US', GBP: 'en-GB', EUR: 'en-IE', AED: 'en-AE', AUD: 'en-AU', CAD: 'en-CA', SGD: 'en-SG' };
function guessTaxLabel(c) {
  if (['INR', 'AUD', 'NZD', 'SGD', 'CAD', 'MYR'].includes(c)) return 'GST';
  if (['GBP', 'EUR', 'AED', 'SAR', 'ZAR', 'KES', 'NGN', 'BHD', 'OMR'].includes(c)) return 'VAT';
  return c === 'USD' ? 'Sales tax' : 'Tax';
}
const mapTenant = (r) => ({ id: id(r.id), name: r.name, region: r.region, timezone: r.timezone, currency: r.currency, status: r.status, createdAt: r.created_at });

const Tenants = {
  async findById(tenantId) {
    const r = await one('SELECT * FROM tenants WHERE id = ?', [tenantId]);
    return r ? mapTenant(r) : null;
  },
  // A new business with settings and starter lists, ready to bill.
  async create(p, run = q) {
    const timezone = validTz(p.timezone) ? p.timezone : 'UTC';
    const currency = str(p.currency || 'USD').toUpperCase().slice(0, 3) || 'USD';
    const t = (await run(`INSERT INTO tenants (name, region, timezone, currency) VALUES (?, ?, ?, ?) RETURNING id`, [str(p.name, 255), str(p.region), timezone, currency]))[0];
    await Settings.update(t.id, { businessName: str(p.name, 255), currency, timezone, locale: p.locale || LOCALES[currency] || 'en-US', taxLabel: guessTaxLabel(currency) }, run);
    for (const [listName, items] of Object.entries(DEFAULT_LISTS)) {
      for (const [i, it] of items.entries()) {
        await run('INSERT INTO custom_lists (tenant_id, list_name, name, label, type, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?)', [t.id, listName, it.name, it.label || null, it.type || null, it.color || null, i]);
      }
    }
    return t.id;
  },
  async allWithUsers() {
    const tenants = await q('SELECT * FROM tenants ORDER BY created_at DESC, id DESC');
    const users = await q('SELECT id, tenant_id, username, display_name, role, active, last_login_at FROM users ORDER BY id');
    return tenants.map((t) => ({
      ...mapTenant(t),
      users: users.filter((u) => u.tenant_id === t.id).map((u) => ({ id: id(u.id), username: u.username, displayName: u.display_name, role: u.role, active: u.active, lastLoginAt: u.last_login_at })),
    }));
  },
  async setStatus(tenantId, status) {
    await q('UPDATE tenants SET status = ? WHERE id = ?', [status, tenantId]);
  },
};

// ================================================================ lists
const KNOWN_LISTS = ['categories', 'tables', 'paymentMethods', 'units'];
const mapList = (r) => ({ id: id(r.id), name: r.name, label: r.label, type: r.type, color: r.color, sortOrder: r.sort_order });
const Lists = {
  known: (name) => KNOWN_LISTS.includes(name),
  async all(tenantId, listName) {
    return (await q('SELECT * FROM custom_lists WHERE tenant_id = ? AND list_name = ? ORDER BY sort_order, id', [tenantId, listName])).map(mapList);
  },
  async everything(tenantId) {
    const out = Object.fromEntries(KNOWN_LISTS.map((k) => [k, []]));
    (await q('SELECT * FROM custom_lists WHERE tenant_id = ? ORDER BY sort_order, id', [tenantId])).forEach((r) => out[r.list_name] && out[r.list_name].push(mapList(r)));
    return out;
  },
  async exists(tenantId, listName, name, exceptId = 0) {
    return !!(await one('SELECT id FROM custom_lists WHERE tenant_id = ? AND list_name = ? AND name = ? AND id <> ?', [tenantId, listName, name, Number(exceptId) || 0]));
  },
  async create(tenantId, listName, p) {
    const r = await one(
      `INSERT INTO custom_lists (tenant_id, list_name, name, label, type, color, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, (SELECT COALESCE(MAX(sort_order), -1) + 1 FROM custom_lists WHERE tenant_id = ? AND list_name = ?)) RETURNING *`,
      [tenantId, listName, str(p.name, 255), p.label != null ? str(p.label, 255) : null, p.type || null, p.color || null, tenantId, listName]
    );
    return mapList(r);
  },
  async update(tenantId, listName, itemId, p) {
    const cols = { name: 'name', label: 'label', type: 'type', color: 'color', sortOrder: 'sort_order' };
    const sets = [];
    const params = [];
    for (const [k, c] of Object.entries(cols)) {
      if (k in p) {
        sets.push(`${c} = ?`);
        params.push(k === 'sortOrder' ? Number(p[k]) || 0 : p[k] == null ? null : str(p[k], 255));
      }
    }
    if (sets.length) await q(`UPDATE custom_lists SET ${sets.join(', ')} WHERE id = ? AND list_name = ? AND tenant_id = ?`, [...params, itemId, listName, tenantId]);
    const r = await one('SELECT * FROM custom_lists WHERE id = ? AND list_name = ? AND tenant_id = ?', [itemId, listName, tenantId]);
    return r ? mapList(r) : null;
  },
  async remove(tenantId, listName, itemId) {
    await q('DELETE FROM custom_lists WHERE id = ? AND list_name = ? AND tenant_id = ?', [itemId, listName, tenantId]);
  },
};

// ================================================================ users
const ROLES = ['admin', 'manager', 'cashier'];
const USERNAME_RE = /^[A-Za-z0-9._@+-]{3,64}$/;
const mapUser = (r) => ({ id: id(r.id), username: r.username, displayName: r.display_name, role: r.role, active: r.active, lastLoginAt: r.last_login_at, createdAt: r.created_at });
const Users = {
  ROLES,
  USERNAME_RE,
  // Pre-auth lookup (not tenant-scoped): usernames are globally unique.
  async findByUsername(username) {
    return one(`SELECT u.*, t.status AS tenant_status, t.timezone FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE LOWER(u.username) = LOWER(?)`, [username]);
  },
  async findSessionUser(userId) {
    return one(`SELECT u.*, t.status AS tenant_status, t.timezone FROM users u JOIN tenants t ON t.id = u.tenant_id WHERE u.id = ?`, [userId]);
  },
  async create(tenantId, p, run = q) {
    const role = ROLES.includes(p.role) ? p.role : 'cashier';
    const r = (await run('INSERT INTO users (tenant_id, username, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?) RETURNING id', [tenantId, p.username, p.passwordHash, str(p.displayName || p.username, 255), role]))[0];
    return r.id;
  },
  async touchLogin(userId) {
    await q('UPDATE users SET last_login_at = NOW() WHERE id = ?', [userId]);
  },
  async list(tenantId) {
    return (await q('SELECT * FROM users WHERE tenant_id = ? ORDER BY active DESC, id', [tenantId])).map(mapUser);
  },
  async find(tenantId, userId) {
    const r = await one('SELECT * FROM users WHERE tenant_id = ? AND id = ?', [tenantId, userId]);
    return r ? mapUser(r) : null;
  },
  async activeAdmins(tenantId) {
    return (await one(`SELECT COUNT(*) AS n FROM users WHERE tenant_id = ? AND role = 'admin' AND active`, [tenantId])).n;
  },
  async update(tenantId, userId, p, hash) {
    const sets = [];
    const params = [];
    if (p.displayName !== undefined) sets.push('display_name = ?') && params.push(str(p.displayName, 255));
    if (ROLES.includes(p.role)) sets.push('role = ?') && params.push(p.role);
    if ('active' in p) sets.push('active = ?') && params.push(bool(p.active));
    if (p.password) sets.push('password_hash = ?') && params.push(await hash(p.password));
    if (sets.length) await q(`UPDATE users SET ${sets.join(', ')} WHERE tenant_id = ? AND id = ?`, [...params, tenantId, userId]);
    return Users.find(tenantId, userId);
  },
};

// ================================================================ products
const mapProduct = (r) => ({
  id: id(r.id),
  sku: r.sku,
  name: r.name,
  category: r.category,
  description: r.description || '',
  price: r.price,
  cost: r.cost,
  stock: r.stock,
  minStock: r.min_stock,
  trackStock: r.track_stock,
  tax: r.tax,
  barcode: r.barcode || '',
  unit: r.unit,
  active: r.active,
  createdAt: r.created_at,
});
const num = (v) => Math.max(0, Number(v) || 0);

const Stock = {
  REASONS: ['opening', 'sale', 'refund', 'restock', 'adjustment', 'damage', 'return'],
  // Every stock change goes through here so the movement history is complete.
  async adjust(run, tenantId, productId, delta, reason, note = '', reference = '', userName = '', tz = 'UTC') {
    const p = (await run('SELECT id, sku, name, stock, track_stock FROM products WHERE id = ? AND tenant_id = ? FOR UPDATE', [productId, tenantId]))[0];
    if (!p) return null;
    if (!p.track_stock && !['opening', 'adjustment', 'restock'].includes(reason)) return p.stock;
    const after = Math.round((p.stock + Number(delta)) * 1000) / 1000;
    await run('UPDATE products SET stock = ?, updated_at = NOW() WHERE id = ? AND tenant_id = ?', [after, productId, tenantId]);
    await run(
      `INSERT INTO stock_movements (tenant_id, product_id, sku, product_name, delta, stock_after, reason, note, reference, user_name, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [tenantId, productId, p.sku, p.name, delta, after, Stock.REASONS.includes(reason) ? reason : 'adjustment', str(note, 255), str(reference, 64), str(userName, 255), nowIn(tz)]
    );
    return after;
  },
  async movements(tenantId, f = {}) {
    const where = ['tenant_id = ?'];
    const params = [tenantId];
    if (f.productId) where.push('product_id = ?') && params.push(f.productId);
    if (f.reason) where.push('reason = ?') && params.push(f.reason);
    const limit = Math.min(500, Math.max(1, Number(f.limit) || 100));
    return (await q(`SELECT * FROM stock_movements WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT ${limit}`, params)).map((r) => ({
      id: id(r.id),
      productId: id(r.product_id),
      sku: r.sku,
      productName: r.product_name,
      delta: r.delta,
      stockAfter: r.stock_after,
      reason: r.reason,
      note: r.note,
      reference: r.reference,
      userName: r.user_name,
      createdAt: r.created_at,
    }));
  },
};

const Products = {
  map: mapProduct,
  async all(tenantId) {
    return (await q('SELECT * FROM products WHERE tenant_id = ? ORDER BY name', [tenantId])).map(mapProduct);
  },
  async find(tenantId, productId) {
    const r = await one('SELECT * FROM products WHERE id = ? AND tenant_id = ?', [Number(productId) || 0, tenantId]);
    return r ? mapProduct(r) : null;
  },
  async skuExists(tenantId, sku, exceptId = 0) {
    return !!(await one('SELECT id FROM products WHERE tenant_id = ? AND LOWER(sku) = LOWER(?) AND id <> ?', [tenantId, sku, Number(exceptId) || 0]));
  },
  async nextSku(tenantId) {
    let n = (await one('SELECT COUNT(*) AS n FROM products WHERE tenant_id = ?', [tenantId])).n + 1;
    for (;;) {
      const sku = 'P' + String(n).padStart(4, '0');
      if (!(await Products.skuExists(tenantId, sku))) return sku;
      n++;
    }
  },
  async create(tenantId, p, userName, tz) {
    const sku = str(p.sku, 64) || (await Products.nextSku(tenantId));
    return tx(async (run) => {
      const r = (
        await run(
          `INSERT INTO products (tenant_id, sku, name, category, description, price, cost, stock, min_stock, track_stock, tax, barcode, unit, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?) RETURNING id`,
          [tenantId, sku, str(p.name, 255), str(p.category, 64), str(p.description, 2000), num(p.price), num(p.cost), num(p.minStock), 'trackStock' in p ? bool(p.trackStock) : true, num(p.tax), str(p.barcode, 64) || null, str(p.unit, 32) || 'piece', 'active' in p ? bool(p.active) : true]
        )
      )[0];
      const opening = Number(p.stock) || 0;
      if (opening) await Stock.adjust(run, tenantId, r.id, opening, 'opening', 'Opening stock', '', userName, tz);
      return mapProduct((await run('SELECT * FROM products WHERE id = ?', [r.id]))[0]);
    });
  },
  // Stock is not editable here: it changes only through Stock.adjust.
  async update(tenantId, productId, p) {
    const cols = { sku: 'sku', name: 'name', category: 'category', description: 'description', price: 'price', cost: 'cost', minStock: 'min_stock', tax: 'tax', barcode: 'barcode', unit: 'unit' };
    const sets = [];
    const params = [];
    for (const [k, c] of Object.entries(cols)) {
      if (!(k in p)) continue;
      let v = p[k];
      if (['price', 'cost', 'minStock', 'tax'].includes(k)) v = num(v);
      else if (k === 'barcode') v = str(v, 64) || null;
      else v = str(v, k === 'description' ? 2000 : 255);
      sets.push(`${c} = ?`);
      params.push(v);
    }
    for (const [k, c] of Object.entries({ active: 'active', trackStock: 'track_stock' })) {
      if (k in p) sets.push(`${c} = ?`) && params.push(bool(p[k]));
    }
    if (sets.length) await q(`UPDATE products SET ${sets.join(', ')}, updated_at = NOW() WHERE id = ? AND tenant_id = ?`, [...params, productId, tenantId]);
    return Products.find(tenantId, productId);
  },
  async remove(tenantId, productId) {
    await q('DELETE FROM products WHERE id = ? AND tenant_id = ?', [productId, tenantId]);
  },
};

// ================================================================ customers
const mapCustomer = (r) => ({
  id: id(r.id),
  name: r.name,
  phone: r.phone || '',
  email: r.email || '',
  address: r.address || '',
  notes: r.notes || '',
  loyaltyPoints: r.loyalty_points,
  totalSpent: r.total_spent,
  visits: r.visits,
  lastVisitAt: r.last_visit_at,
  createdAt: r.created_at,
});
const cleanPhone = (v) => String(v || '').replace(/[^0-9+]/g, '');
const Customers = {
  cleanPhone,
  async all(tenantId, term = '') {
    const params = [tenantId];
    let sql = 'SELECT * FROM customers WHERE tenant_id = ?';
    if (term) {
      sql += ' AND (name ILIKE ? OR phone ILIKE ? OR email ILIKE ?)';
      const like = `%${term}%`;
      params.push(like, like, like);
    }
    return (await q(sql + ' ORDER BY COALESCE(last_visit_at, created_at) DESC LIMIT 1000', params)).map(mapCustomer);
  },
  async find(tenantId, customerId, run = q) {
    const r = (await run('SELECT * FROM customers WHERE id = ? AND tenant_id = ?', [Number(customerId) || 0, tenantId]))[0];
    return r ? mapCustomer(r) : null;
  },
  async findByPhone(tenantId, phone, run = q) {
    const r = (await run('SELECT * FROM customers WHERE phone = ? AND tenant_id = ?', [phone, tenantId]))[0];
    return r ? mapCustomer(r) : null;
  },
  clean(p) {
    return {
      name: str(p.name, 255),
      phone: cleanPhone(p.phone) || null,
      email: str(p.email, 255) || null,
      address: str(p.address, 500) || null,
      notes: str(p.notes, 2000) || null,
    };
  },
  async create(tenantId, p, run = q) {
    const d = Customers.clean(p);
    const r = (await run('INSERT INTO customers (tenant_id, name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?) RETURNING *', [tenantId, d.name, d.phone, d.email, d.address, d.notes]))[0];
    return mapCustomer(r);
  },
  async update(tenantId, customerId, p) {
    const current = await Customers.find(tenantId, customerId);
    if (!current) return null;
    const d = Customers.clean({ ...current, ...p });
    await q('UPDATE customers SET name = ?, phone = ?, email = ?, address = ?, notes = ? WHERE id = ? AND tenant_id = ?', [d.name, d.phone, d.email, d.address, d.notes, customerId, tenantId]);
    return Customers.find(tenantId, customerId);
  },
  async remove(tenantId, customerId) {
    await q('DELETE FROM customers WHERE id = ? AND tenant_id = ?', [customerId, tenantId]);
  },
  // Applies (sign = 1) or reverses (sign = -1) a sale's effect on lifetime stats.
  async recordSale(run, tenantId, customerId, total, points, sign, tz) {
    if (sign > 0) {
      await run('UPDATE customers SET visits = visits + 1, total_spent = total_spent + ?, loyalty_points = loyalty_points + ?, last_visit_at = ? WHERE id = ? AND tenant_id = ?', [total, points, nowIn(tz), customerId, tenantId]);
    } else {
      await run('UPDATE customers SET visits = GREATEST(0, visits - 1), total_spent = GREATEST(0, total_spent - ?), loyalty_points = GREATEST(0, loyalty_points - ?) WHERE id = ? AND tenant_id = ?', [total, points, customerId, tenantId]);
    }
  },
};

// ================================================================ open orders
const mapOrder = (r) => ({ key: r.order_key, label: r.label, data: r.data || {}, userName: r.user_name, createdAt: r.created_at, updatedAt: r.updated_at });
const OpenOrders = {
  async all(tenantId) {
    return (await q('SELECT * FROM open_orders WHERE tenant_id = ? ORDER BY updated_at DESC', [tenantId])).map(mapOrder);
  },
  async save(tenantId, key, label, data, userName) {
    const r = await one(
      `INSERT INTO open_orders (tenant_id, order_key, label, data, user_name) VALUES (?, ?, ?, ?::jsonb, ?)
       ON CONFLICT (tenant_id, order_key) DO UPDATE SET label = EXCLUDED.label, data = EXCLUDED.data, user_name = EXCLUDED.user_name, updated_at = NOW()
       RETURNING *`,
      [tenantId, key, str(label, 255), JSON.stringify(data || {}), str(userName, 255)]
    );
    return mapOrder(r);
  },
  async remove(tenantId, key, run = q) {
    await run('DELETE FROM open_orders WHERE tenant_id = ? AND order_key = ?', [tenantId, key]);
  },
};

// ================================================================ platform admins (operator console)
const Admins = {
  async exists() {
    return (await one('SELECT COUNT(*) AS n FROM platform_admins')).n > 0;
  },
  async findByUsername(username) {
    return one('SELECT * FROM platform_admins WHERE LOWER(username) = LOWER(?)', [username]);
  },
  async find(adminId) {
    return one('SELECT * FROM platform_admins WHERE id = ?', [adminId]);
  },
  async create(p) {
    return (await one('INSERT INTO platform_admins (username, password_hash, display_name) VALUES (?, ?, ?) RETURNING id', [p.username, p.passwordHash, str(p.displayName || p.username, 255)])).id;
  },
  async touchLogin(adminId) {
    await q('UPDATE platform_admins SET last_login_at = NOW() WHERE id = ?', [adminId]);
  },
};

module.exports = { Settings, Tenants, Lists, Users, Products, Stock, Customers, OpenOrders, Admins, fail };
