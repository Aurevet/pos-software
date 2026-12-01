/* simplepos — settings */
(async function () {
  'use strict';
  const { esc, icon } = App;
  await App.boot({ title: 'Settings', role: 'admin' });

  const SECTIONS = [
    ['business', 'Business', 'store'],
    ['billing', 'Billing & tax', 'percent'],
    ['receipt', 'Receipt', 'printer'],
    ['lists', 'Tables & lists', 'layers'],
    ['staff', 'Staff & roles', 'users'],
  ];
  const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SAR', 'SGD', 'AUD', 'CAD', 'LKR', 'NPR', 'BDT', 'PKR', 'MYR', 'ZAR', 'KES', 'NGN'];
  const LOCALES = [
    ['en-IN', 'English (India)'], ['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-AE', 'English (UAE)'], ['en-SG', 'English (Singapore)'],
    ['en-AU', 'English (Australia)'], ['hi-IN', 'हिन्दी (India)'], ['ar-AE', 'العربية'], ['fr-FR', 'Français'], ['de-DE', 'Deutsch'], ['es-ES', 'Español'],
  ];
  let section = (location.hash || '#business').slice(1);
  if (!SECTIONS.find((s) => s[0] === section)) section = 'business';

  const view = App.$('#view');
  const welcome = new URLSearchParams(location.search).get('welcome');
  view.innerHTML = `
    ${welcome ? `<div class="card card-pad row" style="background:var(--brand-soft);border-color:transparent">${icon('check')}<div class="grow"><b>Welcome to simplepos!</b><div class="small">Check your business details below, then <a href="products.html">add products</a> and start billing.</div></div><a class="btn btn-primary btn-sm" href="products.html">Add products</a></div>` : ''}
    <div class="settings">
      <nav class="settings-nav">${SECTIONS.map(([k, l, i]) => `<button data-s="${k}">${icon(i)}${l}</button>`).join('')}</nav>
      <div id="section"></div>
    </div>`;
  App.$('.settings-nav').addEventListener('click', (e) => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    section = b.dataset.s;
    history.replaceState(null, '', '#' + section);
    render();
  });

  const S = () => App.session.settings;
  async function saveSettings(changes, btn) {
    try {
      const updated = await App.busy(btn, () => App.api('settings', { method: 'PUT', body: changes }));
      App.session.settings = updated;
      App.toast('Settings saved');
      return updated;
    } catch (e) {
      App.error(e);
    }
  }
  const sw = (name, title, desc, checked) =>
    `<label class="switch"><input type="checkbox" name="${name}" ${checked ? 'checked' : ''}><span class="track"></span><span class="switch-text"><b>${title}</b><small>${desc}</small></span></label>`;

  function render() {
    App.$$('.settings-nav [data-s]').forEach((b) => b.classList.toggle('active', b.dataset.s === section));
    ({ business, billing, receipt, lists, staff })[section]();
  }

  // ------------------------------------------------------------ business
  function business() {
    const s = S();
    let zones = [];
    try {
      zones = Intl.supportedValuesOf('timeZone');
    } catch (e) {
      zones = [s.timezone, 'UTC', 'Asia/Kolkata', 'Asia/Dubai', 'Europe/London', 'America/New_York'];
    }
    if (!zones.includes(s.timezone)) zones.unshift(s.timezone);
    App.$('#section').innerHTML = `
      <form class="settings-section" id="f">
        <div class="card"><div class="card-head"><div><h2>Business details</h2><p>Shown on receipts and the sidebar.</p></div></div>
          <div class="card-body form-grid">
            <div class="field span-2"><label>Business name</label><input class="input" name="businessName" value="${esc(s.businessName)}" required></div>
            <div class="field span-2"><label>Address</label><input class="input" name="address" value="${esc(s.address)}"></div>
            <div class="field"><label>Phone</label><input class="input" name="phone" value="${esc(s.phone)}"></div>
            <div class="field"><label>Email</label><input class="input" name="email" type="email" value="${esc(s.email)}"></div>
            <div class="field"><label>Tax registration number</label><input class="input mono" name="taxId" value="${esc(s.taxId)}" placeholder="e.g. GSTIN / VAT number"></div>
            <div class="field"><label>Tax name</label><input class="input" name="taxLabel" value="${esc(s.taxLabel)}" placeholder="GST, VAT, Sales tax"></div>
          </div></div>
        <div class="card"><div class="card-head"><div><h2>Region</h2><p>Currency, number format and the shop's clock (used for “today” in reports).</p></div></div>
          <div class="card-body form-grid-3">
            <div class="field"><label>Currency</label><select class="select" name="currency">${CURRENCIES.map((c) => `<option ${c === s.currency ? 'selected' : ''}>${c}</option>`).join('')}</select></div>
            <div class="field"><label>Number format</label><select class="select" name="locale">${LOCALES.map(([v, l]) => `<option value="${v}" ${v === s.locale ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
            <div class="field"><label>Time zone</label><select class="select" name="timezone">${zones.map((z) => `<option ${z === s.timezone ? 'selected' : ''}>${z}</option>`).join('')}</select></div>
          </div>
          <div class="card-foot"><span class="muted small grow" id="sample"></span><button class="btn btn-primary" type="submit">Save changes</button></div></div>
      </form>`;
    const f = App.$('#f');
    const sample = () => {
      try {
        App.$('#sample').textContent = 'Preview: ' + new Intl.NumberFormat(f.locale.value, { style: 'currency', currency: f.currency.value }).format(123456.5);
      } catch (e) {}
    };
    f.addEventListener('change', sample);
    sample();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (await saveSettings(App.formData(f), f.querySelector('[type=submit]'))) App.$('.brand-name').textContent = S().businessName;
    });
  }

  // ------------------------------------------------------------ billing
  function billing() {
    const s = S();
    const types = s.orderTypes || [];
    App.$('#section').innerHTML = `
      <form class="settings-section" id="f">
        <div class="card"><div class="card-head"><div><h2>Prices & tax</h2></div></div>
          <div class="card-body stack">
            ${sw('pricesIncludeTax', 'Prices include tax', 'Turn on if the price on your menu already includes tax (common for MRP retail). Off = tax is added at checkout.', s.pricesIncludeTax)}
            ${sw('roundTotals', 'Round bill totals', 'Round the final amount to the nearest whole unit; the difference shows as “Round off”.', s.roundTotals)}
          </div></div>
        <div class="card"><div class="card-head"><div><h2>Order types</h2><p>Choose what the billing screen offers.</p></div></div>
          <div class="card-body stack">
            <div class="row" style="flex-wrap:wrap;gap:16px">${Object.entries(App.ORDER_TYPES)
              .map(([k, v]) => `<label class="row" style="gap:8px;cursor:pointer"><input type="checkbox" data-ot="${k}" ${types.includes(k) ? 'checked' : ''}> ${icon(v.icon, 'icon-sm')} ${v.label}</label>`)
              .join('')}</div>
            <div class="field" style="max-width:280px"><label>Default order type</label><select class="select" name="defaultOrderType">${Object.entries(App.ORDER_TYPES)
              .map(([k, v]) => `<option value="${k}" ${k === s.defaultOrderType ? 'selected' : ''}>${v.label}</option>`)
              .join('')}</select></div>
            ${sw('enableTables', 'Table service', 'Show the floor plan and keep running tabs per table (dine-in).', s.enableTables)}
          </div></div>
        <div class="card"><div class="card-head"><div><h2>Checkout</h2></div></div>
          <div class="card-body stack">
            ${sw('askCustomer', 'Require a customer on every bill', 'Useful for delivery or membership stores.', s.askCustomer)}
            ${sw('allowOversell', 'Allow selling out-of-stock items', 'If off, the till blocks items with no stock left.', s.allowOversell)}
            <div class="form-grid">
              <div class="field"><label>Invoice number prefix</label><input class="input mono" name="invoicePrefix" value="${esc(s.invoicePrefix)}" maxlength="12"><span class="hint">Next invoice: <b class="mono">${esc(s.invoicePrefix)}${String((s.invoiceSeq || 0) + 1).padStart(5, '0')}</b></span></div>
            </div>
          </div></div>
        <div class="card"><div class="card-head"><div><h2>Loyalty</h2></div></div>
          <div class="card-body stack">
            ${sw('loyaltyEnabled', 'Reward customers with points', 'Points are earned when a customer is attached to a paid bill and reversed on refund.', s.loyaltyEnabled)}
            <div class="field" style="max-width:280px"><label>Points per 100 spent</label><input class="input num" name="loyaltyPointsPer100" data-type="number" type="number" min="0" step="1" value="${s.loyaltyPointsPer100}"></div>
          </div>
          <div class="card-foot"><button class="btn btn-primary" type="submit">Save changes</button></div></div>
      </form>`;
    const f = App.$('#f');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = App.formData(f);
      d.orderTypes = App.$$('[data-ot]', f).filter((x) => x.checked).map((x) => x.dataset.ot);
      delete d.undefined;
      if (!d.orderTypes.length) return App.toast('Keep at least one order type', 'error');
      if (!d.orderTypes.includes(d.defaultOrderType)) d.defaultOrderType = d.orderTypes[0];
      await saveSettings(d, f.querySelector('[type=submit]'));
      billing();
    });
  }

  // ------------------------------------------------------------ receipt
  function receipt() {
    const s = S();
    App.$('#section').innerHTML = `
      <div class="grid grid-main" style="align-items:start">
        <form class="card" id="f">
          <div class="card-head"><div><h2>Receipt</h2><p>How printed receipts look.</p></div></div>
          <div class="card-body stack">
            <div class="field"><label>Paper size</label><div class="segmented" id="width">${[['58', '58 mm'], ['80', '80 mm'], ['a4', 'A4']].map(([v, l]) => `<button type="button" data-w="${v}">${l}</button>`).join('')}</div></div>
            <div class="field"><label>Header line <span class="muted">(optional)</span></label><input class="input" name="receiptHeader" value="${esc(s.receiptHeader)}" placeholder="e.g. Open 8am – 10pm daily"></div>
            <div class="field"><label>Footer message</label><input class="input" name="receiptFooter" value="${esc(s.receiptFooter)}"></div>
            ${sw('showTaxBreakdown', 'Show tax by rate', 'List each tax rate separately (e.g. GST 5%, GST 18%).', s.showTaxBreakdown)}
            ${sw('autoPrint', 'Print automatically after payment', 'Opens the print dialog as soon as a sale is completed.', s.autoPrint)}
          </div>
          <div class="card-foot"><button class="btn" type="button" id="test">${icon('printer', 'icon-sm')}Test print</button><button class="btn btn-primary" type="submit">Save changes</button></div>
        </form>
        <div><div class="label" style="margin-bottom:8px">Preview</div><div class="receipt-preview" id="preview" style="max-width:340px"></div></div>
      </div>`;
    const f = App.$('#f');
    let width = s.receiptWidth || '80';
    const sampleSale = () => ({
      invoiceNumber: (s.invoicePrefix || '') + '00042', createdAt: new Date(), orderType: 'dine-in', tableName: 'T4', cashierName: App.session.user.name,
      customerName: 'Ananya Rao', customerPhone: '98450 12345', subtotal: 470, discount: 0, tax: 23.5, roundOff: 0.5, total: 494, changeDue: 6, pointsEarned: 9, status: 'paid',
      items: [{ name: 'Cappuccino', quantity: 2, price: 180, discount: 0, taxRate: 5, taxAmount: 18, note: 'less sugar' }, { name: 'Butter Croissant', quantity: 1, price: 110, discount: 0, taxRate: 5, taxAmount: 5.5 }],
      payments: [{ method: 'Cash', amount: 494 }],
    });
    const preview = () => {
      const saved = App.session.settings;
      App.session.settings = { ...saved, ...App.formData(f), receiptWidth: width };
      App.$('#preview').innerHTML = App.receiptHTML(sampleSale());
      App.session.settings = saved;
      App.$$('#width button').forEach((b) => b.classList.toggle('active', b.dataset.w === width));
    };
    App.$('#width').addEventListener('click', (e) => {
      const b = e.target.closest('[data-w]');
      if (b) {
        width = b.dataset.w;
        preview();
      }
    });
    f.addEventListener('input', preview);
    f.addEventListener('change', preview);
    App.$('#test').addEventListener('click', () => {
      const saved = App.session.settings;
      App.session.settings = { ...saved, ...App.formData(f), receiptWidth: width };
      App.printReceipt(sampleSale());
      App.session.settings = saved;
    });
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      await saveSettings({ ...App.formData(f), receiptWidth: width }, f.querySelector('[type=submit]'));
    });
    preview();
  }

  // ------------------------------------------------------------ lists
  const LIST_META = {
    categories: { title: 'Categories', desc: 'Group products on the billing screen. Colours mark the product tiles.', placeholder: 'e.g. Beverages', icon: 'grid' },
    tables: { title: 'Tables', desc: 'Your floor plan. Group tables by area (e.g. Indoor, Patio).', placeholder: 'e.g. T7', icon: 'table' },
    paymentMethods: { title: 'Payment methods', desc: 'Shown as buttons when taking payment. Keep “Cash” for change calculation.', placeholder: 'e.g. Sodexo', icon: 'wallet' },
    units: { title: 'Units', desc: 'Units for selling and stock (piece, kg, litre…).', placeholder: 'e.g. dozen', icon: 'box' },
  };
  function lists() {
    App.$('#section').innerHTML = `<div class="settings-section">${Object.keys(LIST_META)
      .map((k) => `<div class="card" id="list-${k}"></div>`)
      .join('')}</div>`;
    Object.keys(LIST_META).forEach(renderList);
  }
  function renderList(name) {
    const meta = LIST_META[name];
    const items = App.list(name);
    const host = App.$('#list-' + name);
    host.innerHTML = `
      <div class="card-head"><div><h2>${meta.title}</h2><p>${meta.desc}</p></div><span class="badge">${items.length}</span></div>
      <div class="list-editor">${items
        .map(
          (it) => `<div class="list-item" data-id="${it.id}">
          ${name === 'categories' ? `<span class="chip-dot" style="width:14px;height:14px;border-radius:4px;background:${esc(it.color || App.categoryColor(it.name))}"></span>` : icon(meta.icon, 'icon-sm')}
          <div class="grow"><b>${esc(name === 'categories' ? it.label || it.name : it.name)}</b>${name === 'tables' && it.label ? ` <span class="muted small">· ${esc(it.label)}</span>` : ''}${name === 'units' && it.label ? ` <span class="muted small">· ${esc(it.label)}</span>` : ''}</div>
          <button class="btn btn-ghost btn-icon btn-sm" data-edit title="Edit">${icon('edit', 'icon-sm')}</button>
          <button class="btn btn-ghost btn-icon btn-sm" data-del title="Delete">${icon('trash', 'icon-sm')}</button></div>`
        )
        .join('') || '<div class="list-item muted small">Nothing yet.</div>'}</div>
      <form class="card-foot" data-add style="justify-content:flex-start">
        <input class="input" name="name" placeholder="${meta.placeholder}" style="max-width:260px" required>
        ${name === 'tables' ? '<input class="input" name="label" placeholder="Area (e.g. Indoor)" style="max-width:200px">' : ''}
        ${name === 'units' ? '<input class="input" name="label" placeholder="Display name (optional)" style="max-width:200px">' : ''}
        <button class="btn" type="submit">${icon('plus', 'icon-sm')}Add</button>
      </form>`;
    host.querySelector('[data-add]').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = App.formData(e.target);
      if (name === 'categories') d.color = App.CATEGORY_COLORS[items.length % App.CATEGORY_COLORS.length];
      if (name === 'tables') {
        d.type = 'table';
        d.label = d.label || (items[items.length - 1] || {}).label || 'Main';
      }
      try {
        await App.api('lists', { method: 'POST', query: { list: name }, body: d });
        await App.reloadLists();
        renderList(name);
        App.toast(`${d.name} added`);
        App.$('#list-' + name + ' [data-add] input').focus();
      } catch (ex) {
        App.error(ex);
      }
    });
    host.querySelector('.list-editor').addEventListener('click', async (e) => {
      const row = e.target.closest('[data-id]');
      if (!row) return;
      const it = items.find((x) => x.id === row.dataset.id);
      if (e.target.closest('[data-del]')) {
        if (!(await App.confirm({ title: `Delete “${esc(it.label || it.name)}”?`, message: name === 'categories' ? 'Products in this category keep it but show it as uncategorised in filters.' : '', confirmText: 'Delete', danger: true }))) return;
        try {
          await App.api('lists', { method: 'DELETE', query: { list: name, id: it.id } });
          await App.reloadLists();
          renderList(name);
        } catch (ex) {
          App.error(ex);
        }
      }
      if (e.target.closest('[data-edit]')) editItem(name, it);
    });
  }
  function editItem(name, it) {
    let color = it.color || App.categoryColor(it.name);
    const m = App.modal({
      title: `Edit ${LIST_META[name].title.toLowerCase().replace(/s$/, '')}`,
      size: 'sm',
      body: `<form id="lf" class="stack">
        ${name === 'categories'
          ? `<div class="field"><label>Name</label><input class="input" name="label" value="${esc(it.label || it.name)}" required></div>
             <div class="field"><label>Colour</label><div class="color-pick">${App.CATEGORY_COLORS.map((c) => `<button type="button" data-c="${c}" style="background:${c}" aria-label="${c}"></button>`).join('')}</div></div>`
          : `<div class="field"><label>Name</label><input class="input" name="name" value="${esc(it.name)}" required></div>`}
        ${name === 'tables' ? `<div class="field"><label>Area</label><input class="input" name="label" value="${esc(it.label || '')}"></div>` : ''}
        ${name === 'units' ? `<div class="field"><label>Display name</label><input class="input" name="label" value="${esc(it.label || '')}"></div>` : ''}
      </form>`,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="lf">Save</button>',
    });
    const syncColor = () => m.$$('[data-c]').forEach((b) => b.classList.toggle('active', b.dataset.c.toLowerCase() === String(color).toLowerCase()));
    m.$('.color-pick')?.addEventListener('click', (e) => {
      const b = e.target.closest('[data-c]');
      if (b) {
        color = b.dataset.c;
        syncColor();
      }
    });
    syncColor();
    m.$('#lf').addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = App.formData(e.target);
      if (name === 'categories') d.color = color;
      try {
        await App.api('lists', { method: 'PUT', query: { list: name, id: it.id }, body: d });
        await App.reloadLists();
        renderList(name);
        m.close();
      } catch (ex) {
        App.error(ex);
      }
    });
  }

  // ------------------------------------------------------------ staff
  const ROLE_INFO = {
    admin: ['Owner / admin', 'Everything, including settings and staff accounts.'],
    manager: ['Manager', 'Products, stock, reports, refunds and billing.'],
    cashier: ['Cashier', 'Billing, sales history and customers only.'],
  };
  async function staff() {
    App.$('#section').innerHTML = `<div class="settings-section"><div class="card"><div class="card-head"><div><h2>Staff accounts</h2><p>Give every person their own login so sales and refunds are traceable.</p></div><button class="btn btn-primary" id="addUser">${icon('userPlus', 'icon-sm')}Add staff</button></div><div id="users" class="table-wrap"><div class="card-body"><div class="skeleton" style="height:120px"></div></div></div></div>
      <div class="grid grid-3">${Object.entries(ROLE_INFO).map(([, [l, d]]) => `<div class="card card-pad"><span class="badge badge-brand">${l}</span><p class="small muted" style="margin-top:8px">${d}</p></div>`).join('')}</div></div>`;
    let users = [];
    const draw = () => {
      App.$('#users').innerHTML = `<table class="table"><thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead><tbody>${users
        .map(
          (u) => `<tr><td><div class="cell-main"><span class="avatar">${esc(App.initials(u.displayName))}</span><b>${esc(u.displayName)}</b>${u.id === App.session.user.id ? ' <span class="badge">You</span>' : ''}</div></td>
          <td class="mono">${esc(u.username)}</td><td>${esc(ROLE_INFO[u.role] ? ROLE_INFO[u.role][0] : u.role)}</td><td>${u.lastLoginAt ? App.ago(u.lastLoginAt) : '<span class="muted">Never</span>'}</td>
          <td>${u.active ? '<span class="badge badge-success"><span class="dot"></span>Active</span>' : '<span class="badge"><span class="dot"></span>Disabled</span>'}</td>
          <td class="r"><button class="btn btn-sm" data-u="${u.id}">${icon('edit', 'icon-sm')}Edit</button></td></tr>`
        )
        .join('')}</tbody></table>`;
    };
    const load = async () => {
      try {
        users = await App.api('users');
        draw();
      } catch (e) {
        App.error(e);
      }
    };
    const edit = (u) => {
      const isNew = !u;
      u = u || { role: 'cashier', active: true };
      const m = App.modal({
        title: isNew ? 'Add staff member' : `Edit ${u.displayName}`,
        body: `<form id="uf" class="stack" autocomplete="off">
          <div class="form-grid">
            <div class="field"><label>Full name</label><input class="input" name="displayName" value="${esc(u.displayName || '')}" required></div>
            <div class="field"><label>Username</label><input class="input mono" name="username" value="${esc(u.username || '')}" ${isNew ? 'required' : 'disabled'} autocapitalize="none"></div>
          </div>
          <div class="field"><label>Role</label><div class="stack" style="gap:8px">${Object.entries(ROLE_INFO)
            .map(([k, [l, d]]) => `<label class="result" style="border-color:var(--line)"><input type="radio" name="role" value="${k}" ${u.role === k ? 'checked' : ''}><div><b>${l}</b><small>${d}</small></div></label>`)
            .join('')}</div></div>
          <div class="field"><label>${isNew ? 'Password' : 'New password'}</label><input class="input" name="password" type="password" ${isNew ? 'required' : ''} minlength="6" autocomplete="new-password" placeholder="${isNew ? 'At least 6 characters' : 'Leave blank to keep the current password'}"></div>
          ${isNew ? '' : sw('active', 'Account active', 'Disabled accounts cannot sign in. Their sales history is kept.', u.active)}
          <div class="form-error hidden"></div></form>`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="uf">${isNew ? 'Create account' : 'Save changes'}</button>`,
      });
      m.$('#uf').addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = App.formData(e.target);
        d.role = (m.$('[name=role]:checked') || {}).value || 'cashier';
        if (!d.password) delete d.password;
        if (!isNew) delete d.username;
        try {
          await App.busy(m.$('[type=submit]'), () => (isNew ? App.api('users', { method: 'POST', body: d }) : App.api('users', { method: 'PUT', query: { id: u.id }, body: d })));
          m.close();
          App.toast(isNew ? `Account created for ${d.displayName}` : 'Staff member updated');
          load();
        } catch (ex) {
          const err = m.$('.form-error');
          err.textContent = ex.message;
          err.classList.remove('hidden');
        }
      });
    };
    App.$('#addUser').addEventListener('click', () => edit());
    App.$('#users').addEventListener('click', (e) => {
      const b = e.target.closest('[data-u]');
      if (b) edit(users.find((x) => x.id === b.dataset.u));
    });
    load();
  }

  render();
  window.addEventListener('hashchange', () => {
    section = (location.hash || '#business').slice(1);
    render();
  });
})();
