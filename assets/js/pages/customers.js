/* simplepos — customers */
(async function () {
  'use strict';
  const { esc, money, icon } = App;
  await App.boot({ title: 'Customers', role: 'cashier' });

  const view = App.$('#view');
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Customers</h1><p>Contact details, visit history and loyalty points.</p></div>
      <div class="row"><button class="btn" id="export">${icon('download', 'icon-sm')}Export CSV</button><button class="btn btn-primary" id="add">${icon('userPlus', 'icon-sm')}Add customer</button></div>
    </div>
    <div class="grid grid-4" id="stats"></div>
    <div class="card">
      <div class="toolbar">
        <div class="input-wrap">${icon('search')}<input class="input" id="q" type="search" placeholder="Search name, phone or email"></div>
        <select class="select" id="sort"><option value="recent">Recently seen</option><option value="spent">Top spenders</option><option value="visits">Most visits</option><option value="name">Name A–Z</option></select>
        <span class="spacer"></span><span class="muted small" id="count"></span>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Customer</th><th>Phone</th><th class="r">Visits</th><th class="r">Total spent</th><th class="r">Points</th><th>Last visit</th></tr></thead>
        <tbody id="rows"></tbody></table></div>
    </div>`;

  let all = [];
  let query = '';
  let sort = 'recent';

  async function load() {
    try {
      all = await App.api('customers');
      render();
    } catch (e) {
      App.error(e);
    }
  }

  function render() {
    const q = query.toLowerCase();
    let list = all.filter((c) => !q || c.name.toLowerCase().includes(q) || (c.phone || '').includes(q) || (c.email || '').toLowerCase().includes(q));
    const sorters = {
      recent: (a, b) => String(b.lastVisitAt || b.createdAt).localeCompare(String(a.lastVisitAt || a.createdAt)),
      spent: (a, b) => b.totalSpent - a.totalSpent,
      visits: (a, b) => b.visits - a.visits,
      name: (a, b) => a.name.localeCompare(b.name),
    };
    list = list.sort(sorters[sort]);
    const spent = all.reduce((s, c) => s + c.totalSpent, 0);
    const monthAgo = App.addDays(App.today(), -30);
    App.$('#stats').innerHTML = [
      ['Customers', App.number(all.length), 'users'],
      ['Active (30 days)', App.number(all.filter((c) => c.lastVisitAt && c.lastVisitAt.slice(0, 10) >= monthAgo).length), 'clock'],
      ['Lifetime spend', money(spent), 'trend'],
      ['Points outstanding', App.number(all.reduce((s, c) => s + c.loyaltyPoints, 0)), 'star'],
    ]
      .map(([l, v, i]) => `<div class="card stat"><div class="stat-label">${icon(i, 'icon-sm')}${l}</div><div class="stat-value">${v}</div></div>`)
      .join('');
    App.$('#count').textContent = `${list.length} of ${all.length}`;
    App.$('#rows').innerHTML = list.length
      ? list
          .map(
            (c) => `<tr class="clickable" data-id="${c.id}">
          <td><div class="cell-main"><span class="avatar">${esc(App.initials(c.name))}</span><div><b>${esc(c.name)}</b>${c.email ? `<small>${esc(c.email)}</small>` : ''}</div></div></td>
          <td class="num">${esc(c.phone || '—')}</td>
          <td class="r num">${c.visits}</td>
          <td class="r num strong">${money(c.totalSpent)}</td>
          <td class="r num">${c.loyaltyPoints ? `<span class="badge badge-brand">${App.number(c.loyaltyPoints)}</span>` : '<span class="muted">0</span>'}</td>
          <td>${c.lastVisitAt ? App.ago(c.lastVisitAt) : '<span class="muted">Never</span>'}</td></tr>`
          )
          .join('')
      : `<tr><td colspan="6"><div class="empty">${icon('users')}<h3>${all.length ? 'No matching customers' : 'No customers yet'}</h3><p>Customers are added when you attach a phone number to a bill, or add them here.</p></div></td></tr>`;
  }

  function form(c = {}) {
    const m = App.modal({
      title: c.id ? 'Edit customer' : 'Add customer',
      body: `<form id="cf" class="stack">
        <div class="form-grid">
          <div class="field"><label>Name</label><input class="input" name="name" value="${esc(c.name || '')}" required></div>
          <div class="field"><label>Phone</label><input class="input" name="phone" inputmode="tel" value="${esc(c.phone || '')}"></div>
          <div class="field span-2"><label>Email</label><input class="input" name="email" type="email" value="${esc(c.email || '')}"></div>
          <div class="field span-2"><label>Address</label><input class="input" name="address" value="${esc(c.address || '')}"></div>
          <div class="field span-2"><label>Notes</label><textarea class="textarea" name="notes" placeholder="Preferences, allergies, birthday…">${esc(c.notes || '')}</textarea></div>
        </div><div class="form-error hidden"></div></form>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="cf">${c.id ? 'Save changes' : 'Add customer'}</button>`,
    });
    m.$('#cf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = m.$('.form-error');
      try {
        const data = App.formData(e.target);
        const saved = await App.busy(m.$('[type=submit]'), () =>
          c.id ? App.api('customers', { method: 'PUT', query: { id: c.id }, body: data }) : App.api('customers', { method: 'POST', body: data })
        );
        const i = all.findIndex((x) => x.id === saved.id);
        if (i >= 0) all[i] = saved;
        else all.unshift(saved);
        render();
        m.close();
        App.toast(c.id ? 'Customer updated' : `${saved.name} added`);
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('hidden');
      }
    });
  }

  async function detail(c) {
    const m = App.modal({
      title: c.name,
      subtitle: [c.phone, c.email].filter(Boolean).map(esc).join(' · ') || 'No contact details',
      drawer: true,
      body: `<div class="stack">
        <div class="grid grid-3">
          <div class="card stat"><div class="stat-label">Visits</div><div class="stat-value">${c.visits}</div></div>
          <div class="card stat"><div class="stat-label">Spent</div><div class="stat-value" style="font-size:20px">${money(c.totalSpent)}</div></div>
          <div class="card stat"><div class="stat-label">Points</div><div class="stat-value">${App.number(c.loyaltyPoints)}</div></div>
        </div>
        ${c.address ? `<div><div class="label">Address</div><p>${esc(c.address)}</p></div>` : ''}
        ${c.notes ? `<div><div class="label">Notes</div><p style="white-space:pre-wrap">${esc(c.notes)}</p></div>` : ''}
        <div><div class="label" style="margin-bottom:8px">Recent bills</div><div id="hist"><div class="skeleton" style="height:120px"></div></div></div>
        <p class="muted small">Customer since ${App.date(c.createdAt)}</p></div>`,
      footer: `${App.can('manager') ? `<button class="btn btn-danger-ghost" data-del>${icon('trash', 'icon-sm')}Delete</button>` : ''}<span class="spacer"></span><button class="btn" data-edit>${icon('edit', 'icon-sm')}Edit</button>`,
    });
    m.$('[data-edit]').addEventListener('click', () => {
      m.close();
      form(c);
    });
    m.$('[data-del]')?.addEventListener('click', async () => {
      if (!(await App.confirm({ title: `Delete ${esc(c.name)}?`, message: 'Their past bills are kept, but the customer record and points are removed.', confirmText: 'Delete', danger: true }))) return;
      try {
        await App.api('customers', { method: 'DELETE', query: { id: c.id } });
        all = all.filter((x) => x.id !== c.id);
        render();
        m.close();
        App.toast('Customer deleted');
      } catch (e) {
        App.error(e);
      }
    });
    try {
      const res = await App.api('sales', { query: { customerId: c.id, limit: 15 } });
      m.$('#hist').innerHTML = res.items.length
        ? `<div class="card"><table class="table">${res.items
            .map(
              (s) => `<tr class="clickable" data-sale="${s.id}"><td><b>${esc(s.invoiceNumber)}</b><br><small class="muted">${App.dateTime(s.createdAt)}</small></td>
              <td class="small muted">${esc(s.items.map((i) => i.name).slice(0, 3).join(', '))}${s.items.length > 3 ? '…' : ''}</td>
              <td class="r num strong">${money(s.total)}${s.status === 'refunded' ? '<br><span class="badge badge-danger">Refunded</span>' : ''}</td></tr>`
            )
            .join('')}</table></div>`
        : '<p class="muted small">No bills yet.</p>';
      m.$('#hist').addEventListener('click', (e) => {
        const r = e.target.closest('[data-sale]');
        if (r) location.href = 'sales.html?id=' + r.dataset.sale;
      });
    } catch (e) {
      m.$('#hist').innerHTML = `<p class="muted small">${esc(e.message)}</p>`;
    }
  }

  App.$('#rows').addEventListener('click', (e) => {
    const tr = e.target.closest('[data-id]');
    if (tr) detail(all.find((c) => c.id === tr.dataset.id));
  });
  App.$('#add').addEventListener('click', () => form());
  App.$('#q').addEventListener('input', (e) => {
    query = e.target.value.trim();
    render();
  });
  App.$('#sort').addEventListener('change', (e) => {
    sort = e.target.value;
    render();
  });
  App.$('#export').addEventListener('click', () =>
    App.downloadCSV('customers.csv', [
      ['Name', 'Phone', 'Email', 'Address', 'Visits', 'Total spent', 'Points', 'Last visit', 'Notes'],
      ...all.map((c) => [c.name, c.phone, c.email, c.address, c.visits, c.totalSpent, c.loyaltyPoints, c.lastVisitAt, c.notes]),
    ])
  );

  App.$('#rows').innerHTML = `<tr><td colspan="6"><div class="skeleton" style="height:180px"></div></td></tr>`;
  load();
})();
