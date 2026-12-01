/* simplepos — sales history */
(async function () {
  'use strict';
  const { esc, money, icon } = App;
  await App.boot({ title: 'Sales', role: 'cashier' });

  const view = App.$('#view');
  const methods = App.list('paymentMethods');
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Sales</h1><p>Every bill, with receipts, reprints and refunds.</p></div>
      <div class="row"><button class="btn" id="export">${icon('download', 'icon-sm')}Export CSV</button><a class="btn btn-primary" href="pos-billing.html">${icon('plus', 'icon-sm')}New sale</a></div>
    </div>
    <div id="range"></div>
    <div class="grid grid-4" id="summary"></div>
    <div class="card">
      <div class="toolbar">
        <div class="input-wrap">${icon('search')}<input class="input" id="q" type="search" placeholder="Invoice, customer name or phone"></div>
        <select class="select" id="status"><option value="">All statuses</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select>
        <select class="select" id="method"><option value="">All payment methods</option>${methods.map((m) => `<option>${esc(m.name)}</option>`).join('')}</select>
        <span class="spacer"></span><span class="muted small" id="count"></span>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Invoice</th><th>Customer</th><th>Order</th><th class="r">Items</th><th>Payment</th><th class="r">Total</th><th>Status</th></tr></thead>
        <tbody id="rows"></tbody></table></div>
      <div class="card-foot hidden" id="more" style="justify-content:center"><button class="btn">Load more</button></div>
    </div>`;

  const F = { from: App.today(), to: App.today(), q: '', status: '', paymentMethod: '' };
  let items = [];
  let total = 0;
  const range = App.rangePicker(App.$('#range'), {
    onChange: (r) => {
      F.from = r.from;
      F.to = r.to;
      load();
    },
  });

  async function loadSummary() {
    if (!App.can('manager') && (F.from !== App.today() || F.to !== App.today())) {
      App.$('#summary').innerHTML = '';
      return;
    }
    try {
      const r = await App.api('reports', { query: { from: F.from, to: F.to } });
      const t = r.totals;
      App.$('#summary').innerHTML = [
        ['Revenue', money(t.revenue), 'trend'],
        ['Bills', App.number(t.orders), 'receipt'],
        ['Average bill', money(t.averageOrder), 'tag'],
        ['Refunds', `${money(t.refundAmount)} <span class="muted small">(${t.refunds})</span>`, 'undo'],
      ]
        .map(([l, v, i]) => `<div class="card stat"><div class="stat-label">${icon(i, 'icon-sm')}${l}</div><div class="stat-value">${v}</div></div>`)
        .join('');
    } catch (e) {
      App.$('#summary').innerHTML = '';
    }
  }

  async function load(append = false) {
    const rows = App.$('#rows');
    if (!append) rows.innerHTML = Array.from({ length: 6 }, () => `<tr><td colspan="7"><div class="skeleton" style="height:20px"></div></td></tr>`).join('');
    try {
      const res = await App.api('sales', { query: { ...F, limit: 50, offset: append ? items.length : 0 } });
      items = append ? items.concat(res.items) : res.items;
      total = res.total;
      render();
      if (!append) loadSummary();
    } catch (e) {
      App.error(e);
      rows.innerHTML = '';
    }
  }

  function statusBadge(s) {
    return s.status === 'refunded' ? '<span class="badge badge-danger"><span class="dot"></span>Refunded</span>' : '<span class="badge badge-success"><span class="dot"></span>Paid</span>';
  }
  function render() {
    App.$('#count').textContent = `${App.number(total)} bill${total === 1 ? '' : 's'} · ${App.rangeLabel(range.get())}`;
    App.$('#more').classList.toggle('hidden', items.length >= total);
    App.$('#rows').innerHTML = items.length
      ? items
          .map(
            (s) => `<tr class="clickable" data-id="${s.id}">
          <td><b class="num">${esc(s.invoiceNumber)}</b><br><small class="muted">${App.dateTime(s.createdAt)}</small></td>
          <td>${s.customerName && s.customerName !== 'Walk-in' ? `${esc(s.customerName)}<br><small class="muted">${esc(s.customerPhone)}</small>` : '<span class="muted">Walk-in</span>'}</td>
          <td>${esc(App.orderTypeLabel(s.orderType))}${s.tableName ? ` <span class="badge">${esc(s.tableName)}</span>` : ''}</td>
          <td class="r num">${App.qty(s.items.reduce((n, i) => n + i.quantity, 0))}</td>
          <td><span class="row" style="gap:6px">${icon(App.methodIcon(s.paymentMethod), 'icon-sm')}${esc(s.paymentMethod)}</span></td>
          <td class="r num strong">${money(s.total)}</td>
          <td>${statusBadge(s)}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="7"><div class="empty">${icon('receipt')}<h3>No bills found</h3><p>Try another date range or clear the filters.</p></div></td></tr>`;
  }

  App.$('#rows').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) openSale(items.find((s) => s.id === tr.dataset.id));
  });
  App.$('#more button').addEventListener('click', () => load(true));
  App.$('#q').addEventListener(
    'input',
    App.debounce((e) => {
      F.q = e.target.value.trim();
      load();
    }, 300)
  );
  App.$('#status').addEventListener('change', (e) => {
    F.status = e.target.value;
    load();
  });
  App.$('#method').addEventListener('change', (e) => {
    F.paymentMethod = e.target.value;
    load();
  });

  function openSale(sale) {
    const m = App.modal({
      title: sale.invoiceNumber,
      subtitle: `${App.dateTime(sale.createdAt)} · ${esc(sale.cashierName || '')}`,
      drawer: true,
      body: `<div class="stack">
        <div class="row">${statusBadge(sale)}<span class="badge">${esc(App.orderTypeLabel(sale.orderType))}${sale.tableName ? ' · ' + esc(sale.tableName) : ''}</span>${sale.pointsEarned ? `<span class="badge badge-brand">+${sale.pointsEarned} pts</span>` : ''}</div>
        ${sale.status === 'refunded' ? `<div class="form-error">Refunded ${App.dateTime(sale.refundedAt)}${sale.refundReason ? ' — ' + esc(sale.refundReason) : ''}</div>` : ''}
        ${sale.notes ? `<div class="card card-pad small">${icon('note', 'icon-sm')} ${esc(sale.notes)}</div>` : ''}
        <div class="receipt-preview">${App.receiptHTML(sale)}</div></div>`,
      footer: `${App.can('manager') && sale.status === 'paid' ? `<button class="btn btn-danger-ghost" data-refund>${icon('undo', 'icon-sm')}Refund</button>` : ''}<span class="spacer"></span><button class="btn btn-primary" data-print>${icon('printer', 'icon-sm')}Print receipt</button>`,
    });
    m.$('[data-print]').addEventListener('click', () => App.printReceipt(sale));
    m.$('[data-refund]')?.addEventListener('click', async () => {
      const reason = await App.confirm({
        title: `Refund ${sale.invoiceNumber}?`,
        message: `The full amount of <b>${money(sale.total)}</b> is refunded, items go back into stock, and loyalty points are reversed.`,
        confirmText: 'Refund sale',
        danger: true,
        input: { label: 'Reason', placeholder: 'e.g. Wrong item, customer complaint', fallback: 'Refund' },
      });
      if (reason === false) return;
      try {
        const updated = await App.api('sales', { method: 'PUT', query: { id: sale.id, action: 'refund' }, body: { reason } });
        Object.assign(sale, updated);
        m.close();
        render();
        loadSummary();
        App.toast(`${sale.invoiceNumber} refunded`);
      } catch (e) {
        App.error(e);
      }
    });
  }

  App.$('#export').addEventListener('click', async () => {
    try {
      const all = [];
      let offset = 0;
      for (;;) {
        const res = await App.api('sales', { query: { ...F, limit: 200, offset } });
        all.push(...res.items);
        offset += res.items.length;
        if (!res.items.length || offset >= res.total) break;
      }
      App.downloadCSV(`sales_${F.from}_to_${F.to}.csv`, [
        ['Invoice', 'Date', 'Customer', 'Phone', 'Order type', 'Table', 'Cashier', 'Items', 'Subtotal', 'Discount', 'Tax', 'Round off', 'Total', 'Payment', 'Status'],
        ...all.map((s) => [s.invoiceNumber, s.createdAt, s.customerName, s.customerPhone, App.orderTypeLabel(s.orderType), s.tableName, s.cashierName, s.items.reduce((n, i) => n + i.quantity, 0), s.subtotal, s.discount, s.tax, s.roundOff, s.total, s.payments.map((p) => `${p.method} ${p.amount}`).join(' + '), s.status]),
      ]);
    } catch (e) {
      App.error(e);
    }
  });

  await load();
  const deep = new URLSearchParams(location.search).get('id');
  if (deep) {
    try {
      openSale(await App.api('sales', { query: { id: deep } }));
    } catch (e) {
      App.error(e);
    }
  }
})();
