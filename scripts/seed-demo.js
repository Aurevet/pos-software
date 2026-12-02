// Demo business: catalogue, tables, customers, three staff logins and N days
// of realistic sales, inserted in bulk (fast even against a cloud database).
//
//   npm run db:seed                       30 days
//   npm run db:seed -- --days 7
//   npm run db:seed -- --reset            wipe ALL data first (asks to confirm)
//
// Logins: owner/owner123  manager/manager123  cashier/cashier123
'use strict';

require('./env');
const bcrypt = require('bcryptjs');
const readline = require('readline');
const db = require('../api/_backend/db');
const { nowIn, todayIn, r2 } = require('../api/_backend/lib');
const { calculate } = require('../api/_backend/bill');
const { Settings, Tenants, Lists, Products, Customers, OpenOrders } = require('../api/_backend/models');

const args = process.argv.slice(2);
const flag = (n) => args.includes('--' + n);
const opt = (n, d) => {
  const i = args.indexOf('--' + n);
  return i >= 0 && args[i + 1] ? args[i + 1] : d;
};
const TZ = 'Asia/Kolkata';
const DAYS = Math.max(1, Math.min(90, Number(opt('days', 30))));

// Deterministic randomness so every seed looks the same.
let seed = 20261201;
const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
const randInt = (a, b) => a + Math.floor(rand() * (b - a + 1));
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const weighted = (w) => {
  const entries = Object.entries(w);
  let r = rand() * entries.reduce((s, [, v]) => s + v, 0);
  for (const [k, v] of entries) if ((r -= v) <= 0) return k;
  return entries[0][0];
};

async function confirm(question) {
  if (flag('yes')) return true;
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await new Promise((r) => rl.question(question, r));
  rl.close();
  return answer.trim().toLowerCase() === 'yes';
}

async function insertMany(table, cols, rows, returning = '') {
  const out = [];
  const per = Math.max(1, Math.floor(20000 / cols.length));
  for (let i = 0; i < rows.length; i += per) {
    const chunk = rows.slice(i, i + per);
    const values = chunk.map((r) => `(${r.map(() => '?').join(', ')})`).join(', ');
    const res = await db.q(`INSERT INTO ${table} (${cols.join(', ')}) VALUES ${values}${returning ? ' RETURNING ' + returning : ''}`, chunk.flat());
    out.push(...res);
  }
  return out;
}

(async () => {
  const kind = await db.kind();
  console.log(`Database: ${kind === 'postgres' ? 'Postgres (DATABASE_URL)' : 'embedded ./.data'}`);

  if (flag('reset')) {
    if (!(await confirm('This DELETES ALL businesses, sales and logins in this database. Type "yes" to continue: '))) return console.log('Cancelled.');
    await db.q('TRUNCATE tenants, platform_admins RESTART IDENTITY CASCADE');
    console.log('All data removed.');
  }
  if (await db.one(`SELECT id FROM users WHERE username = 'owner'`)) {
    console.log("Demo data already exists (user 'owner'). Use --reset to start over.");
    process.exit(0);
  }

  const t0 = Date.now();
  const tenantId = await Tenants.create({ name: 'Brew & Bake Café', currency: 'INR', timezone: TZ, region: 'IN' });
  await Settings.update(tenantId, {
    businessName: 'Brew & Bake Café',
    address: '12, 80 Feet Road, Indiranagar, Bengaluru 560038',
    phone: '+91 80 4123 9876',
    email: 'hello@brewandbake.example',
    taxId: '29ABCDE1234F1Z5',
    taxLabel: 'GST',
    locale: 'en-IN',
    invoicePrefix: 'BB-',
    receiptFooter: 'Thank you! Follow us @brewandbake',
    roundTotals: true,
    loyaltyPointsPer100: 2,
  });

  await db.q(`DELETE FROM custom_lists WHERE tenant_id = ? AND list_name IN ('categories', 'tables')`, [tenantId]);
  const categories = [['coffee', 'Coffee', '#8A5A3B'], ['tea', 'Tea', '#4D7C0F'], ['bakery', 'Bakery', '#C2410C'], ['meals', 'Meals', '#B42318'], ['desserts', 'Desserts', '#BE185D'], ['beverages', 'Beverages', '#0369A1'], ['merch', 'Merchandise', '#4F46E5']];
  for (const [name, label, color] of categories) await Lists.create(tenantId, 'categories', { name, label, color });
  const tables = [['T1', 'Indoor'], ['T2', 'Indoor'], ['T3', 'Indoor'], ['T4', 'Indoor'], ['T5', 'Indoor'], ['T6', 'Indoor'], ['W1', 'Window'], ['W2', 'Window'], ['P1', 'Patio'], ['P2', 'Patio'], ['P3', 'Patio'], ['P4', 'Patio']];
  for (const [name, label] of tables) await Lists.create(tenantId, 'tables', { name, label, type: 'table' });
  await Lists.create(tenantId, 'paymentMethods', { name: 'Wallet' });

  // [sku, name, category, price, cost, tax, trackStock, stock, minStock, unit, barcode]
  const catalogue = [
    ['COF-01', 'Espresso', 'coffee', 120, 28, 5, 0, 0, 0, 'piece', ''], ['COF-02', 'Cappuccino', 'coffee', 180, 42, 5, 0, 0, 0, 'piece', ''],
    ['COF-03', 'Café Latte', 'coffee', 190, 45, 5, 0, 0, 0, 'piece', ''], ['COF-04', 'Americano', 'coffee', 150, 30, 5, 0, 0, 0, 'piece', ''],
    ['COF-05', 'Flat White', 'coffee', 200, 48, 5, 0, 0, 0, 'piece', ''], ['COF-06', 'Cold Brew', 'coffee', 220, 50, 5, 0, 0, 0, 'piece', ''],
    ['COF-07', 'Mocha', 'coffee', 210, 52, 5, 0, 0, 0, 'piece', ''], ['COF-08', 'Hazelnut Frappé', 'coffee', 240, 60, 5, 0, 0, 0, 'piece', ''],
    ['TEA-01', 'Masala Chai', 'tea', 80, 15, 5, 0, 0, 0, 'piece', ''], ['TEA-02', 'Green Tea', 'tea', 110, 20, 5, 0, 0, 0, 'piece', ''],
    ['TEA-03', 'Iced Lemon Tea', 'tea', 140, 28, 5, 0, 0, 0, 'piece', ''], ['TEA-04', 'Earl Grey', 'tea', 120, 22, 5, 0, 0, 0, 'piece', ''],
    ['BAK-01', 'Butter Croissant', 'bakery', 110, 38, 5, 1, 400, 15, 'piece', ''], ['BAK-02', 'Chocolate Muffin', 'bakery', 120, 40, 5, 1, 300, 12, 'piece', ''],
    ['BAK-03', 'Blueberry Muffin', 'bakery', 130, 44, 5, 1, 260, 12, 'piece', ''], ['BAK-04', 'Cinnamon Roll', 'bakery', 140, 46, 5, 1, 230, 10, 'piece', ''],
    ['BAK-05', 'Banana Bread', 'bakery', 150, 50, 5, 1, 160, 8, 'piece', ''], ['BAK-06', 'Garlic Focaccia', 'bakery', 160, 52, 5, 1, 130, 8, 'piece', ''],
    ['MEA-01', 'Veg Club Sandwich', 'meals', 220, 80, 5, 0, 0, 0, 'piece', ''], ['MEA-02', 'Chicken Pesto Panini', 'meals', 280, 110, 5, 0, 0, 0, 'piece', ''],
    ['MEA-03', 'Paneer Tikka Wrap', 'meals', 240, 90, 5, 0, 0, 0, 'piece', ''], ['MEA-04', 'Penne Arrabbiata', 'meals', 290, 100, 5, 0, 0, 0, 'piece', ''],
    ['MEA-05', 'Caesar Salad', 'meals', 260, 95, 5, 0, 0, 0, 'piece', ''], ['MEA-06', 'Avocado Toast', 'meals', 310, 130, 5, 0, 0, 0, 'piece', ''],
    ['DES-01', 'Tiramisu', 'desserts', 240, 85, 5, 1, 140, 6, 'piece', ''], ['DES-02', 'NY Cheesecake', 'desserts', 260, 95, 5, 1, 120, 6, 'piece', ''],
    ['DES-03', 'Walnut Brownie', 'desserts', 140, 45, 5, 1, 220, 10, 'piece', ''], ['BEV-01', 'Mineral Water 500ml', 'beverages', 30, 12, 12, 1, 260, 24, 'piece', '8901058000017'],
    ['BEV-02', 'Fresh Orange Juice', 'beverages', 160, 55, 5, 0, 0, 0, 'piece', ''], ['BEV-03', 'Sparkling Water', 'beverages', 90, 40, 12, 1, 90, 12, 'piece', '8901058000024'],
    ['BEV-04', 'Bottled Cold Coffee', 'beverages', 120, 55, 12, 1, 70, 12, 'piece', '8901058000031'], ['MER-01', 'House Blend Beans 250g', 'merch', 650, 320, 5, 1, 40, 8, 'pack', '8906012340011'],
    ['MER-02', 'Ceramic Mug', 'merch', 450, 180, 18, 1, 22, 5, 'piece', '8906012340028'], ['MER-03', 'Travel Tumbler', 'merch', 899, 410, 18, 1, 9, 4, 'piece', '8906012340035'],
    ['MER-04', 'French Press 600ml', 'merch', 1499, 780, 18, 1, 6, 3, 'piece', '8906012340042'], ['MER-05', 'Drip Coffee Bags (10)', 'merch', 399, 170, 5, 1, 30, 6, 'box', '8906012340059'],
  ];
  const products = [];
  for (const [sku, name, category, price, cost, tax, track, stock, minStock, unit, barcode] of catalogue) {
    products.push(await Products.create(tenantId, { sku, name, category, price, cost, tax, trackStock: !!track, stock, minStock, unit, barcode }, 'System', TZ));
  }
  process.stdout.write(`Catalogue: ${products.length} products. `);

  const people = [['Ananya Rao', '9845012345'], ['Rohan Mehta', '9886023456'], ['Priya Nair', '9900134567'], ['Karthik Iyer', '9741045678'], ['Sneha Kulkarni', '9008156789'], ['Arjun Shetty', '9886267890'], ['Meera Pillai', '9945378901'], ['Vikram Desai', '9611489012'], ['Divya Menon', '9035590123'], ['Aditya Bose', '9448601234'], ['Ishita Kapoor', '9972712345'], ['Nikhil Joshi', '9663823456'], ['Farah Khan', '9739934567'], ['Sameer Reddy', '9980045678']];
  const customers = [];
  for (const [name, phone] of people) customers.push(await Customers.create(tenantId, { name, phone }));

  const staff = [['owner', 'owner123', 'Aarav Sharma', 'admin'], ['manager', 'manager123', 'Neha Gupta', 'manager'], ['cashier', 'cashier123', 'Ravi Kumar', 'cashier']];
  const users = [];
  for (const [username, pw, name, role] of staff) {
    const row = await db.one('INSERT INTO users (tenant_id, username, password_hash, display_name, role) VALUES (?, ?, ?, ?, ?) RETURNING id', [tenantId, username, await bcrypt.hash(pw, 10), name, role]);
    users.push({ id: row.id, name });
  }
  const tills = [users[2], users[2], users[1], users[0]];

  // ---- generate sales in memory ----
  const settings = await Settings.get(tenantId);
  const byCat = {};
  products.forEach((p) => (byCat[p.category] = byCat[p.category] || []).push(p));
  const catW = { coffee: 38, tea: 12, bakery: 20, meals: 14, desserts: 8, beverages: 6, merch: 2 };
  const hourW = { 8: 4, 9: 9, 10: 10, 11: 7, 12: 6, 13: 9, 14: 7, 15: 5, 16: 6, 17: 8, 18: 8, 19: 7, 20: 5, 21: 3 };
  const now = nowIn(TZ);
  const today = todayIn(TZ);
  const addDays = (ymd, n) => {
    const d = new Date(ymd + 'T12:00:00Z');
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  const pad = (n) => String(n).padStart(2, '0');

  const sales = [];
  const left = new Map(products.map((p) => [p.id, p.trackStock ? p.stock : Infinity])); // never oversell in demo data
  for (let back = DAYS - 1; back >= 0; back--) {
    const day = addDays(today, -back);
    const dow = new Date(day + 'T12:00:00Z').getUTCDay();
    const n = randInt(14, 24) + (dow === 0 || dow === 6 ? randInt(6, 12) : 0);
    const stamps = [];
    for (let i = 0; i < n; i++) {
      const s = `${day} ${pad(weighted(hourW))}:${pad(randInt(0, 59))}:${pad(randInt(0, 59))}`;
      if (s < now) stamps.push(s);
    }
    stamps.sort();
    for (const createdAt of stamps) {
      const lines = new Map();
      const count = Number(weighted({ 1: 30, 2: 38, 3: 22, 4: 10 }));
      for (let l = 0; l < count; l++) {
        const p = pick(byCat[weighted(catW)]);
        const qty = p.category === 'merch' ? 1 : Number(weighted({ 1: 75, 2: 20, 3: 5 }));
        if (left.get(p.id) < qty) continue;
        left.set(p.id, left.get(p.id) - qty);
        const existing = lines.get(p.id);
        if (existing) existing.quantity += qty;
        else lines.set(p.id, { productId: Number(p.id), sku: p.sku, name: p.name, category: p.category, price: p.price, taxRate: p.tax, quantity: qty, discount: 0, note: '' });
      }
      if (!lines.size) continue;
      const type = weighted({ counter: 40, 'dine-in': 38, takeaway: 16, delivery: 6 });
      const customer = rand() < 0.38 ? pick(customers) : null;
      const bill = calculate([...lines.values()], rand() < 0.08 ? { type: 'percent', value: 10 } : {}, settings);
      const method = weighted({ UPI: 46, Cash: 28, Card: 22, Wallet: 4 });
      let payments;
      let paid = bill.total;
      if (method === 'Cash') {
        const tender = bill.total <= 100 ? 100 : bill.total <= 200 ? 200 : bill.total <= 500 ? 500 : Math.ceil(bill.total / 100) * 100;
        paid = randInt(1, 3) === 1 ? bill.total : tender;
        payments = [{ method: 'Cash', amount: bill.total }];
      } else if (rand() < 0.05 && bill.total > 300) {
        payments = [{ method: 'Cash', amount: 200 }, { method: 'UPI', amount: r2(bill.total - 200) }];
      } else payments = [{ method, amount: bill.total }];
      const used = [...new Set(payments.map((x) => x.method))];
      sales.push({
        createdAt,
        type,
        table: type === 'dine-in' ? pick(tables)[0] : '',
        customer,
        bill,
        payments,
        paid,
        change: r2(paid - bill.total),
        label: used.length > 1 ? 'Split' : used[0],
        till: pick(tills),
        points: customer ? Math.floor((bill.total / 100) * settings.loyaltyPointsPer100) : 0,
        refunded: rand() < 0.004,
      });
    }
  }

  // ---- bulk insert ----
  const saleRows = sales.map((s, i) => [
    tenantId, 'BB-' + String(i + 1).padStart(5, '0'), s.customer ? Number(s.customer.id) : null, s.customer ? s.customer.name : 'Walk-in', s.customer ? s.customer.phone : '',
    s.type, s.table, s.till.id, s.till.name, s.bill.subtotal, s.bill.discount, s.bill.tax, s.bill.roundOff, s.bill.total, s.paid, s.change, s.label, '', s.points,
    s.refunded ? 'refunded' : 'paid', s.refunded ? s.createdAt : null, s.refunded ? 'Customer complaint — wrong order' : null, s.createdAt,
  ]);
  const ids = await insertMany(
    'sales',
    ['tenant_id', 'invoice_number', 'customer_id', 'customer_name', 'customer_phone', 'order_type', 'table_name', 'user_id', 'cashier_name', 'subtotal', 'discount', 'tax', 'round_off', 'total', 'paid', 'change_due', 'payment_method', 'notes', 'points_earned', 'status', 'refunded_at', 'refund_reason', 'created_at'],
    saleRows,
    'id, invoice_number'
  );
  const idByInvoice = new Map(ids.map((r) => [r.invoice_number, r.id]));

  const itemRows = [];
  const payRows = [];
  const moveRows = [];
  const stock = new Map(products.map((p) => [Number(p.id), p.stock]));
  const tracked = new Map(products.map((p) => [Number(p.id), p.trackStock]));
  const custStats = new Map();
  sales.forEach((s, i) => {
    const invoice = 'BB-' + String(i + 1).padStart(5, '0');
    const saleId = idByInvoice.get(invoice);
    for (const l of s.bill.lines) {
      itemRows.push([tenantId, saleId, l.productId, l.sku, l.name, l.category, l.quantity, l.price, l.discount, l.taxRate, l.taxAmount, l.total, '']);
      if (tracked.get(l.productId)) {
        const after = stock.get(l.productId) - l.quantity;
        stock.set(l.productId, after);
        moveRows.push([tenantId, l.productId, l.sku, l.name, -l.quantity, after, 'sale', '', invoice, s.till.name, s.createdAt]);
        if (s.refunded) {
          stock.set(l.productId, after + l.quantity);
          moveRows.push([tenantId, l.productId, l.sku, l.name, l.quantity, after + l.quantity, 'refund', 'Customer complaint', invoice, 'Neha Gupta', s.createdAt]);
        }
      }
    }
    s.payments.forEach((x) => payRows.push([tenantId, saleId, x.method, x.amount, '']));
    if (s.customer && !s.refunded) {
      const c = custStats.get(s.customer.id) || { visits: 0, spent: 0, points: 0, last: null };
      c.visits++;
      c.spent = r2(c.spent + s.bill.total);
      c.points += s.points;
      c.last = s.createdAt;
      custStats.set(s.customer.id, c);
    }
  });
  await insertMany('sale_items', ['tenant_id', 'sale_id', 'product_id', 'sku', 'name', 'category', 'quantity', 'price', 'discount', 'tax_rate', 'tax_amount', 'total', 'note'], itemRows);
  await insertMany('sale_payments', ['tenant_id', 'sale_id', 'method', 'amount', 'reference'], payRows);
  await insertMany('stock_movements', ['tenant_id', 'product_id', 'sku', 'product_name', 'delta', 'stock_after', 'reason', 'note', 'reference', 'user_name', 'created_at'], moveRows);
  for (const [pid, s] of stock) if (tracked.get(pid)) await db.q('UPDATE products SET stock = ? WHERE id = ?', [s, pid]);
  for (const [cid, c] of custStats) await db.q('UPDATE customers SET visits = ?, total_spent = ?, loyalty_points = ?, last_visit_at = ? WHERE id = ?', [c.visits, c.spent, c.points, c.last, cid]);
  await db.q('UPDATE tenant_settings SET invoice_seq = ? WHERE tenant_id = ?', [sales.length, tenantId]);

  // Two running table tabs for the floor plan.
  const bySku = (sku) => products.find((p) => p.sku === sku);
  for (const [table, lines, mins] of [['T2', [['COF-02', 2], ['BAK-01', 2]], 25], ['P1', [['MEA-02', 1], ['MEA-05', 1], ['BEV-02', 2]], 40]]) {
    await OpenOrders.save(tenantId, 'table:' + table, table, {
      orderType: 'dine-in', tableName: table, customer: null, billDiscount: { type: 'amount', value: 0 }, notes: '', openedAt: new Date(Date.now() - mins * 60000).toISOString(),
      items: lines.map(([sku, quantity]) => {
        const p = bySku(sku);
        return { lineId: sku, productId: p.id, sku, name: p.name, price: p.price, taxRate: p.tax, unit: p.unit, category: p.category, quantity, discount: 0, note: '' };
      }),
    }, 'Ravi Kumar');
  }

  console.log(`Sales: ${sales.length} over ${DAYS} days. Done in ${((Date.now() - t0) / 1000).toFixed(1)}s.`);
  console.log('Logins:  owner / owner123   manager / manager123   cashier / cashier123');
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
