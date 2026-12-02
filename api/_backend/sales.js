// Sales (checkout, history, refunds) and reports.
'use strict';

const { q, one, tx } = require('./db');
const { fail, nowIn, r2, str, id } = require('./lib');
const { calculate } = require('./bill');
const { Settings, Stock, Customers, OpenOrders } = require('./models');

const ORDER_TYPES = ['counter', 'dine-in', 'takeaway', 'delivery'];

const mapSale = (r, items, payments) => ({
  id: id(r.id),
  invoiceNumber: r.invoice_number,
  customerId: id(r.customer_id),
  customerName: r.customer_name,
  customerPhone: r.customer_phone,
  orderType: r.order_type,
  tableName: r.table_name,
  cashierName: r.cashier_name,
  subtotal: r.subtotal,
  discount: r.discount,
  tax: r.tax,
  roundOff: r.round_off,
  total: r.total,
  paid: r.paid,
  changeDue: r.change_due,
  paymentMethod: r.payment_method,
  notes: r.notes,
  pointsEarned: r.points_earned,
  status: r.status,
  refundedAt: r.refunded_at,
  refundReason: r.refund_reason,
  createdAt: r.created_at,
  items,
  payments,
});
const mapItem = (r) => ({
  productId: id(r.product_id),
  sku: r.sku,
  name: r.name,
  category: r.category,
  quantity: r.quantity,
  price: r.price,
  discount: r.discount,
  taxRate: r.tax_rate,
  taxAmount: r.tax_amount,
  total: r.total,
  note: r.note,
});

async function hydrate(tenantId, rows, run = q) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [items, payments] = await Promise.all([
    run('SELECT * FROM sale_items WHERE tenant_id = ? AND sale_id = ANY(?::int[]) ORDER BY id', [tenantId, ids]),
    run('SELECT * FROM sale_payments WHERE tenant_id = ? AND sale_id = ANY(?::int[]) ORDER BY id', [tenantId, ids]),
  ]);
  return rows.map((r) =>
    mapSale(
      r,
      items.filter((i) => i.sale_id === r.id).map(mapItem),
      payments.filter((p) => p.sale_id === r.id).map((p) => ({ method: p.method, amount: p.amount, reference: p.reference }))
    )
  );
}

const Sales = {
  async find(tenantId, saleId, run = q) {
    const r = (await run('SELECT * FROM sales WHERE id = ? AND tenant_id = ?', [Number(saleId) || 0, tenantId]))[0];
    return r ? (await hydrate(tenantId, [r], run))[0] : null;
  },

  async search(tenantId, f) {
    const where = ['tenant_id = ?'];
    const params = [tenantId];
    if (f.from) where.push('created_at >= ?') && params.push(f.from + ' 00:00:00');
    if (f.to) where.push('created_at <= ?') && params.push(f.to + ' 23:59:59.999');
    if (f.status) where.push('status = ?') && params.push(f.status);
    if (f.customerId) where.push('customer_id = ?') && params.push(Number(f.customerId) || 0);
    if (f.paymentMethod) where.push('id IN (SELECT sale_id FROM sale_payments WHERE tenant_id = ? AND method = ?)') && params.push(tenantId, f.paymentMethod);
    if (f.q) {
      where.push('(invoice_number ILIKE ? OR customer_name ILIKE ? OR customer_phone ILIKE ?)');
      const like = `%${f.q}%`;
      params.push(like, like, like);
    }
    const w = where.join(' AND ');
    const summary = await one(`SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END), 0) AS revenue FROM sales WHERE ${w}`, params);
    const limit = Math.min(200, Math.max(1, Number(f.limit) || 50));
    const offset = Math.max(0, Number(f.offset) || 0);
    const rows = await q(`SELECT * FROM sales WHERE ${w} ORDER BY created_at DESC, id DESC LIMIT ${limit} OFFSET ${offset}`, params);
    return { items: await hydrate(tenantId, rows), total: summary.n, revenue: summary.revenue };
  },

  // Records a sale. Totals are recomputed here; client totals are ignored.
  async create(tenantId, p, user, tz) {
    const settings = await Settings.get(tenantId);
    const productIds = [...new Set((p.items || []).map((i) => Number(i.productId) || 0).filter(Boolean))];
    const products = new Map();
    if (productIds.length) {
      (await q('SELECT * FROM products WHERE tenant_id = ? AND id = ANY(?::int[])', [tenantId, productIds])).forEach((r) => products.set(r.id, r));
    }

    const items = [];
    for (const raw of p.items || []) {
      const prod = products.get(Number(raw.productId) || 0);
      const quantity = Number(raw.quantity) || 0;
      if (quantity <= 0) continue;
      items.push({
        productId: prod ? prod.id : null,
        sku: prod ? prod.sku : str(raw.sku, 64),
        name: prod ? prod.name : str(raw.name, 255) || 'Item',
        category: prod ? prod.category : '',
        price: raw.price !== undefined && raw.price !== null ? Number(raw.price) : prod ? prod.price : 0,
        quantity,
        discount: Number(raw.discount) || 0,
        taxRate: prod ? prod.tax : Number(raw.taxRate) || 0,
        note: str(raw.note, 255),
      });
    }
    if (!items.length) fail('The bill has no items');

    const bill = calculate(items, p.billDiscount || {}, settings);
    const total = bill.total;

    let payments = (Array.isArray(p.payments) ? p.payments : [])
      .map((x) => ({ method: str(x.method, 64), amount: r2(x.amount), reference: str(x.reference, 128) }))
      .filter((x) => x.amount > 0 && x.method);
    if (!payments.length) payments = [{ method: 'Cash', amount: total, reference: '' }];
    const paid = r2(payments.reduce((s, x) => s + x.amount, 0));
    if (paid + 0.001 < total) fail('Payment is short by ' + (total - paid).toFixed(2));
    const change = r2(paid - total);
    // Change comes out of the cash tender, so per-method report totals
    // equal money actually kept.
    if (change > 0) {
      let remaining = change;
      for (const x of payments) {
        if (/^cash$/i.test(x.method) && remaining > 0) {
          const take = Math.min(x.amount, remaining);
          x.amount = r2(x.amount - take);
          remaining = r2(remaining - take);
        }
      }
      if (remaining > 0) fail('Only cash payments can exceed the total');
    }
    const used = [...new Set(payments.filter((x) => x.amount > 0).map((x) => x.method))];
    const paymentLabel = used.length > 1 ? 'Split' : used[0] || payments[0].method;

    const saleId = await tx(async (run) => {
      let customerId = null;
      let customerName = str(p.customer && p.customer.name, 255);
      let customerPhone = Customers.cleanPhone(p.customer && p.customer.phone);
      if (p.customerId) {
        const c = await Customers.find(tenantId, p.customerId, run);
        if (c) {
          customerId = Number(c.id);
          customerName = c.name;
          customerPhone = c.phone;
        }
      } else if (customerPhone) {
        const c = (await Customers.findByPhone(tenantId, customerPhone, run)) || (await Customers.create(tenantId, { name: customerName || 'Customer ' + customerPhone.slice(-4), phone: customerPhone }, run));
        customerId = Number(c.id);
        customerName = c.name;
      }

      const invoice = await Settings.nextInvoiceNumber(run, tenantId, settings.invoicePrefix);
      const points = customerId && settings.loyaltyEnabled ? Math.floor((total / 100) * Number(settings.loyaltyPointsPer100 || 0)) : 0;
      const orderType = ORDER_TYPES.includes(p.orderType) ? p.orderType : 'counter';
      const createdAt = nowIn(tz);

      const sale = (
        await run(
          `INSERT INTO sales (tenant_id, invoice_number, customer_id, customer_name, customer_phone, order_type, table_name, user_id, cashier_name,
             subtotal, discount, tax, round_off, total, paid, change_due, payment_method, notes, points_earned, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'paid', ?) RETURNING id`,
          [tenantId, invoice, customerId, customerName || 'Walk-in', customerPhone || '', orderType, str(p.tableName, 64), Number(user.id) || null, user.name || '',
            bill.subtotal, bill.discount, bill.tax, bill.roundOff, total, paid, change, paymentLabel, str(p.notes, 500), points, createdAt]
        )
      )[0];

      for (const l of bill.lines) {
        await run(
          `INSERT INTO sale_items (tenant_id, sale_id, product_id, sku, name, category, quantity, price, discount, tax_rate, tax_amount, total, note)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [tenantId, sale.id, l.productId, l.sku, l.name, l.category, l.quantity, l.price, l.discount, l.taxRate, l.taxAmount, l.total, l.note]
        );
        if (l.productId) await Stock.adjust(run, tenantId, l.productId, -l.quantity, 'sale', '', invoice, user.name, tz);
      }
      for (const x of payments) {
        if (x.amount > 0 || payments.length === 1) {
          await run('INSERT INTO sale_payments (tenant_id, sale_id, method, amount, reference) VALUES (?, ?, ?, ?, ?)', [tenantId, sale.id, x.method, x.amount, x.reference]);
        }
      }
      if (customerId) await Customers.recordSale(run, tenantId, customerId, total, points, 1, tz);
      if (p.openOrderKey) await OpenOrders.remove(tenantId, String(p.openOrderKey), run);
      return sale.id;
    });
    return Sales.find(tenantId, saleId);
  },

  // Full refund: stock goes back, customer stats and points are reversed.
  async refund(tenantId, saleId, reason, user, tz) {
    await tx(async (run) => {
      const sale = (await run('SELECT * FROM sales WHERE id = ? AND tenant_id = ? FOR UPDATE', [Number(saleId) || 0, tenantId]))[0];
      if (!sale) fail('Sale not found', 404);
      if (sale.status !== 'paid') fail('This sale has already been refunded');
      await run(`UPDATE sales SET status = 'refunded', refunded_at = ?, refund_reason = ? WHERE id = ? AND tenant_id = ?`, [nowIn(tz), str(reason || 'Refund', 255), sale.id, tenantId]);
      const items = await run('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?', [sale.id, tenantId]);
      for (const it of items) {
        if (it.product_id) await Stock.adjust(run, tenantId, it.product_id, it.quantity, 'refund', reason, sale.invoice_number, user.name, tz);
      }
      if (sale.customer_id) await Customers.recordSale(run, tenantId, sale.customer_id, sale.total, sale.points_earned, -1, tz);
    });
    return Sales.find(tenantId, saleId);
  },
};

// ================================================================ reports
const Reports = {
  async summary(tenantId, from, to) {
    const range = [tenantId, from + ' 00:00:00', to + ' 23:59:59.999'];
    const R = 'tenant_id = ? AND created_at BETWEEN ? AND ?';
    const SR = 's.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = \'paid\'';
    const [totals, cost, byDay, byHour, byPayment, byOrderType, byCategory, topProducts, byCashier, taxByRate] = await Promise.all([
      one(
        `SELECT COUNT(*) FILTER (WHERE status = 'paid') AS orders,
                COALESCE(SUM(total) FILTER (WHERE status = 'paid'), 0) AS revenue,
                COALESCE(SUM(subtotal) FILTER (WHERE status = 'paid'), 0) AS gross,
                COALESCE(SUM(discount) FILTER (WHERE status = 'paid'), 0) AS discount,
                COALESCE(SUM(tax) FILTER (WHERE status = 'paid'), 0) AS tax,
                COALESCE(SUM(round_off) FILTER (WHERE status = 'paid'), 0) AS round_off,
                COUNT(*) FILTER (WHERE status = 'refunded') AS refunds,
                COALESCE(SUM(total) FILTER (WHERE status = 'refunded'), 0) AS refund_amount,
                COUNT(DISTINCT customer_id) FILTER (WHERE status = 'paid') AS customers
         FROM sales WHERE ${R}`,
        range
      ),
      one(`SELECT COALESCE(SUM(si.quantity * p.cost), 0) AS cost FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN products p ON p.id = si.product_id WHERE ${SR}`, range),
      q(`SELECT to_char(created_at::date, 'YYYY-MM-DD') AS day, COUNT(*) AS orders, SUM(total) AS revenue FROM sales WHERE ${R} AND status = 'paid' GROUP BY 1 ORDER BY 1`, range),
      q(`SELECT EXTRACT(HOUR FROM created_at)::int AS hour, COUNT(*) AS orders, SUM(total) AS revenue FROM sales WHERE ${R} AND status = 'paid' GROUP BY 1 ORDER BY 1`, range),
      q(`SELECT sp.method, COUNT(DISTINCT sp.sale_id) AS orders, SUM(sp.amount) AS amount FROM sale_payments sp JOIN sales s ON s.id = sp.sale_id WHERE ${SR} GROUP BY sp.method ORDER BY amount DESC`, range),
      q(`SELECT order_type AS "orderType", COUNT(*) AS orders, SUM(total) AS revenue FROM sales WHERE ${R} AND status = 'paid' GROUP BY order_type ORDER BY revenue DESC`, range),
      q(`SELECT COALESCE(NULLIF(si.category, ''), 'uncategorised') AS category, SUM(si.quantity) AS quantity, SUM(si.total) AS revenue FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${SR} GROUP BY 1 ORDER BY revenue DESC`, range),
      q(`SELECT si.name, si.sku, SUM(si.quantity) AS quantity, SUM(si.total) AS revenue FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${SR} GROUP BY si.name, si.sku ORDER BY revenue DESC LIMIT 10`, range),
      q(`SELECT cashier_name AS cashier, COUNT(*) AS orders, SUM(total) AS revenue FROM sales WHERE ${R} AND status = 'paid' GROUP BY cashier_name ORDER BY revenue DESC`, range),
      q(`SELECT si.tax_rate AS rate, SUM(si.total - si.tax_amount) AS taxable, SUM(si.tax_amount) AS tax FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${SR} GROUP BY si.tax_rate ORDER BY si.tax_rate`, range),
    ]);
    const round = (rows, keys) => rows.map((r) => ({ ...r, ...Object.fromEntries(keys.map((k) => [k, r2(r[k])])) }));
    const revenue = totals.revenue;
    const orders = totals.orders;
    const netSales = r2(revenue - totals.tax);
    return {
      from,
      to,
      totals: {
        orders,
        revenue: r2(revenue),
        gross: r2(totals.gross),
        discount: r2(totals.discount),
        tax: r2(totals.tax),
        roundOff: r2(totals.round_off),
        netSales,
        cost: r2(cost.cost),
        profit: r2(netSales - cost.cost),
        averageOrder: orders ? r2(revenue / orders) : 0,
        refunds: totals.refunds,
        refundAmount: r2(totals.refund_amount),
        customers: totals.customers,
      },
      byDay: round(byDay, ['revenue']),
      byHour: round(byHour, ['revenue']),
      byPayment: round(byPayment, ['amount']),
      byOrderType: round(byOrderType, ['revenue']),
      byCategory: round(byCategory, ['revenue', 'quantity']),
      topProducts: round(topProducts, ['revenue', 'quantity']),
      byCashier: round(byCashier, ['revenue']),
      taxByRate: round(taxByRate, ['rate', 'taxable', 'tax']),
    };
  },
  async lowStock(tenantId, limit = 8) {
    const { Products } = require('./models');
    return (await q(`SELECT * FROM products WHERE tenant_id = ? AND active AND track_stock AND stock <= min_stock ORDER BY (stock - min_stock) LIMIT ${Number(limit) || 8}`, [tenantId])).map(Products.map);
  },
};

module.exports = { Sales, Reports };
