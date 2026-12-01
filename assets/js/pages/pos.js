/* simplepos — billing screen */
(async function () {
  'use strict';
  const { esc, money, price, icon } = App;

  await App.boot({ title: 'Billing', role: 'cashier', fullBleed: true, collapse: true });
  const settings = () => App.session.settings;
  const user = App.session.user;
  const CART_KEY = 'cart.' + user.id;

  const S = {
    products: [],
    byId: new Map(),
    cat: 'all',
    query: '',
    view: 'menu',
    openOrders: [],
    order: null,
    lastAddedLine: null,
  };

  // ------------------------------------------------------------ order model
  const enabledTypes = () => {
    const types = (settings().orderTypes || ['counter']).filter((t) => App.ORDER_TYPES[t]);
    return types.filter((t) => t !== 'dine-in' || settings().enableTables);
  };
  function newOrder(type) {
    const types = enabledTypes();
    const t = type && types.includes(type) ? type : types.includes(settings().defaultOrderType) ? settings().defaultOrderType : types[0] || 'counter';
    return { key: null, label: '', orderType: t, tableName: '', items: [], customer: null, billDiscount: { type: 'amount', value: 0 }, notes: '', openedAt: new Date().toISOString() };
  }
  const bill = () => App.calcBill(S.order.items, S.order.billDiscount, settings());
  const isTableOrder = () => S.order.key && S.order.key.startsWith('table:');

  // Table tabs are saved to the server shortly after each change. Each save
  // captures a snapshot of *that* order, so switching tables or paying right
  // after an edit can never lose or resurrect a tab.
  const pending = new Map(); // order key -> { label, data, empty }
  async function flushSaves() {
    const entries = [...pending];
    pending.clear();
    for (const [key, snap] of entries) {
      try {
        if (snap.empty) await App.api('orders', { method: 'DELETE', query: { key } });
        else await App.api('orders', { method: 'PUT', query: { key }, body: { label: snap.label, data: snap.data } });
      } catch (e) {
        App.error(e);
      }
    }
    if (entries.length) refreshOpenOrders();
  }
  const flushSoon = App.debounce(flushSaves, 400);
  function persist() {
    if (!isTableOrder()) return;
    pending.set(S.order.key, { label: S.order.tableName, data: orderData(), empty: !S.order.items.length });
    flushSoon();
  }
  window.addEventListener('beforeunload', () => {
    for (const [key, snap] of pending) {
      const url = new URL('orders.php', App.API_BASE);
      url.searchParams.set('key', key);
      fetch(url, {
        method: snap.empty ? 'DELETE' : 'PUT',
        credentials: 'include',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: snap.empty ? undefined : JSON.stringify({ label: snap.label, data: snap.data }),
      });
    }
  });
  function orderData() {
    const o = S.order;
    return { orderType: o.orderType, tableName: o.tableName, items: o.items, customer: o.customer, billDiscount: o.billDiscount, notes: o.notes, openedAt: o.openedAt };
  }
  function changed() {
    if (S.order.key) persist();
    else App.store.set(CART_KEY, S.order);
    renderTicket();
    renderTiles();
  }

  // ------------------------------------------------------------ layout
  const view = App.$('#view');
  view.className = 'pos';
  view.innerHTML = `
    <section class="catalog">
      <div class="catalog-top">
        <div class="input-wrap">
          ${icon('search')}
          <input class="input" id="search" type="search" placeholder="Search products or scan a barcode" autocomplete="off" spellcheck="false" aria-label="Search products">
          <span class="scan-pill" id="scanPill" title="Barcode scanner ready">${icon('scan', 'icon-sm')}<span>Scan</span></span>
        </div>
        <div class="segmented" id="viewToggle" ${settings().enableTables ? '' : 'hidden'}>
          <button data-view="menu" class="active">${icon('grid', 'icon-sm')}Menu</button>
          <button data-view="floor">${icon('table', 'icon-sm')}Tables</button>
        </div>
      </div>
      <div class="cats" id="cats" role="tablist"></div>
      <div class="catalog-scroll" id="catalogScroll"><div class="tiles" id="tiles"></div></div>
      <div class="hint-bar">
        <span><span class="kbd">/</span> search</span>
        <span><span class="kbd">Enter</span> add</span>
        <span><span class="kbd">F4</span> hold</span>
        <span><span class="kbd">F6</span> customer</span>
        <span><span class="kbd">F8</span> discount</span>
        <span><span class="kbd">F9</span> pay</span>
        <span class="spacer"></span>
        <a href="#" id="allShortcuts">All shortcuts</a>
      </div>
    </section>
    <div class="mobile-bar">
      <button class="btn btn-lg grow" id="mOpen">${icon('receipt')}<span id="mCount">0 items</span></button>
      <button class="btn btn-primary btn-lg" id="mPay">Charge <span id="mTotal">${money(0)}</span></button>
    </div>
    <aside class="ticket" aria-label="Current order">
      <div class="ticket-head">
        <div class="row mobile-only"><h2 class="grow">Current order</h2><button class="btn btn-ghost btn-icon btn-sm" id="mClose" aria-label="Close order">${icon('x')}</button></div>
        <div class="segmented full" id="types"></div>
        <div class="ticket-ctx">
          <button class="ctx-btn" id="ctxOrder"></button>
          <button class="ctx-btn" id="ctxCustomer"></button>
        </div>
      </div>
      <div class="ticket-paper" id="paper"></div>
      <div class="ticket-foot">
        <div class="totals" id="totals"></div>
        <div class="ticket-actions">
          <button class="btn btn-ghost" id="actDiscount" title="Bill discount (F8)">${icon('percent')}Discount</button>
          <button class="btn btn-ghost" id="actNote" title="Order note">${icon('note')}Note</button>
          <button class="btn btn-ghost" id="actHold" title="Hold order (F4)">${icon('pause')}Hold</button>
          <button class="btn btn-ghost" id="actClear" title="Clear order">${icon('trash')}Clear</button>
        </div>
        <div class="pay-row"><button class="pay-btn" id="payBtn" disabled><span>Charge <span class="kbd">F9</span></span><span class="amt" id="payAmt">${money(0)}</span></button></div>
      </div>
    </aside>`;

  // Clicking tiles/buttons must not steal focus: a barcode scanner's trailing
  // Enter would otherwise "click" the last-pressed button again.
  view.addEventListener('mousedown', (e) => {
    if (e.target.closest('button') && !e.target.closest('input')) e.preventDefault();
  });

  App.topbarExtra(`<button class="btn btn-sm" id="openOrdersBtn">${icon('layers', 'icon-sm')}<span>Open orders</span><span class="badge badge-brand" id="openCount">0</span></button>`);
  const searchEl = App.$('#search');

  // ------------------------------------------------------------ catalogue
  async function loadProducts() {
    const list = await App.api('products');
    S.products = list.filter((p) => p.active);
    S.byId = new Map(S.products.map((p) => [p.id, p]));
    renderCats();
    renderTiles();
  }
  App.paletteSources.push((q) =>
    q.length < 2
      ? []
      : S.products
          .filter((p) => p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q))
          .slice(0, 8)
          .map((p) => ({ group: 'Add to bill', label: p.name, hint: price(p.price), icon: 'plus', run: () => addProduct(p) }))
  );

  function renderCats() {
    const counts = {};
    S.products.forEach((p) => (counts[p.category] = (counts[p.category] || 0) + 1));
    const cats = App.list('categories').filter((c) => counts[c.name]);
    Object.keys(counts).forEach((slug) => {
      if (!cats.find((c) => c.name === slug)) cats.push({ name: slug, label: App.categoryLabel(slug) });
    });
    App.$('#cats').innerHTML =
      `<button class="cat ${S.cat === 'all' ? 'active' : ''}" data-cat="all">All <span class="count">${S.products.length}</span></button>` +
      cats
        .map(
          (c) =>
            `<button class="cat ${S.cat === c.name ? 'active' : ''}" data-cat="${esc(c.name)}"><span class="chip-dot" style="background:${esc(App.categoryColor(c.name))}"></span>${esc(c.label || c.name)} <span class="count">${counts[c.name]}</span></button>`
        )
        .join('');
  }
  App.$('#cats').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cat]');
    if (!b) return;
    S.cat = b.dataset.cat;
    setView('menu');
    renderCats();
    renderTiles();
  });

  function filtered() {
    const q = S.query.trim().toLowerCase();
    return S.products.filter((p) => {
      if (!q && S.cat !== 'all' && p.category !== S.cat) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || (p.barcode || '').includes(q);
    });
  }
  function inCart(productId) {
    return S.order.items.filter((i) => i.productId === productId).reduce((n, i) => n + Number(i.quantity), 0);
  }
  function stockState(p) {
    if (!p.trackStock) return null;
    const left = p.stock - inCart(p.id);
    if (left <= 0) return { cls: 'out', text: 'Out of stock' };
    if (left <= p.minStock) return { cls: 'low', text: `${App.qty(left)} left` };
    return { cls: '', text: `${App.qty(left)} in stock` };
  }
  function renderTiles() {
    if (S.view !== 'menu') return;
    const list = filtered();
    const tiles = App.$('#tiles');
    tiles.className = 'tiles';
    if (!S.products.length) {
      tiles.innerHTML = `<div class="empty" style="grid-column:1/-1">${icon('box')}<h3>No products yet</h3><p>${App.can('manager') ? 'Add your menu or catalogue to start billing.' : 'Ask a manager to add products.'}</p>${App.can('manager') ? '<a class="btn btn-primary" href="products.html">Add products</a>' : ''}</div>`;
      return;
    }
    if (!list.length) {
      tiles.innerHTML = `<div class="empty" style="grid-column:1/-1">${icon('search')}<h3>No match for “${esc(S.query)}”</h3><p>Try a different name, SKU or barcode.</p></div>`;
      return;
    }
    tiles.innerHTML = list
      .map((p, i) => {
        const q = inCart(p.id);
        const st = stockState(p);
        return `<button class="tile ${st && st.cls === 'out' ? 'is-out' : ''} ${S.query && i === 0 ? 'is-first' : ''}" data-id="${p.id}" style="--tile:${esc(App.categoryColor(p.category))}" title="${esc(p.name)}${p.sku ? ' · ' + esc(p.sku) : ''}">
          ${q ? `<span class="tile-qty">${App.qty(q)}</span>` : ''}
          <span class="tile-name">${esc(p.name)}</span>
          <span class="tile-meta"><span class="tile-price">${price(p.price)}</span>${st ? `<span class="tile-stock ${st.cls}">${st.text}</span>` : ''}</span>
        </button>`;
      })
      .join('');
  }
  App.$('#tiles').addEventListener('click', (e) => {
    const t = e.target.closest('.tile');
    if (t) {
      addProduct(S.byId.get(t.dataset.id));
      t.classList.remove('is-hit');
      void t.offsetWidth;
      t.classList.add('is-hit');
    }
    const tc = e.target.closest('.table-card');
    if (tc) openTable(tc.dataset.table);
  });

  searchEl.addEventListener('input', () => {
    S.query = searchEl.value;
    if (S.query) setView('menu');
    renderTiles();
  });
  searchEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const q = searchEl.value.trim();
      if (!q) return;
      const exact = findByCode(q);
      const pick = exact || filtered()[0];
      if (pick) {
        addProduct(pick);
        searchEl.value = '';
        S.query = '';
        renderTiles();
      } else App.toast(`No product matches “${q}”`, 'error');
    } else if (e.key === 'Escape' && searchEl.value) {
      e.stopPropagation();
      searchEl.value = '';
      S.query = '';
      renderTiles();
    }
  });
  function findByCode(code) {
    const c = String(code).trim().toLowerCase();
    return S.products.find((p) => (p.barcode && p.barcode.toLowerCase() === c) || (p.sku && p.sku.toLowerCase() === c));
  }

  // Barcode scanners "type" very fast and finish with Enter. Catch that
  // anywhere on the page (except inside other inputs).
  let scanBuf = '';
  let scanLast = 0;
  document.addEventListener('keydown', (e) => {
    if (App.topModal()) return;
    if (App.isTyping(e) && e.target !== document.body) return;
    const now = performance.now();
    if (e.key === 'Enter' && scanBuf.length >= 3) {
      const code = scanBuf;
      scanBuf = '';
      const p = findByCode(code);
      if (p) addProduct(p);
      else App.toast(`Unknown barcode ${code}`, 'error');
      e.preventDefault();
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      scanBuf = now - scanLast > 60 ? e.key : scanBuf + e.key;
      scanLast = now;
      if (scanBuf.length >= 3) {
        App.$('#scanPill').classList.add('is-live');
        clearTimeout(window.__scanPill);
        window.__scanPill = setTimeout(() => App.$('#scanPill').classList.remove('is-live'), 400);
      }
    }
  });

  // ------------------------------------------------------------ floor plan
  function setView(v) {
    S.view = v;
    App.$$('#viewToggle button').forEach((b) => b.classList.toggle('active', b.dataset.view === v));
    App.$('#cats').style.display = v === 'menu' ? '' : 'none';
    if (v === 'floor') renderFloor();
    else renderTiles();
  }
  App.$('#viewToggle').addEventListener('click', (e) => {
    const b = e.target.closest('[data-view]');
    if (b) setView(b.dataset.view);
  });
  function renderFloor() {
    if (S.view !== 'floor') return;
    const tiles = App.$('#tiles');
    tiles.className = 'floor';
    const tables = App.list('tables');
    if (!tables.length) {
      tiles.innerHTML = `<div class="empty">${icon('table')}<h3>No tables set up</h3><p>Add tables in Settings → Tables & lists.</p></div>`;
      return;
    }
    const areas = {};
    tables.forEach((t) => (areas[t.label || 'Floor'] = areas[t.label || 'Floor'] || []).push(t));
    tiles.innerHTML = Object.entries(areas)
      .map(([area, list]) => {
        const busyCount = list.filter((t) => openFor(t.name)).length;
        return `<div class="floor-area"><h3>${esc(area)} <span class="badge">${busyCount}/${list.length} occupied</span></h3><div class="floor-grid">${list
          .map((t) => {
            const o = openFor(t.name);
            const total = o ? App.calcBill(o.data.items || [], o.data.billDiscount, settings()).total : 0;
            const current = S.order.tableName === t.name && isTableOrder();
            return `<button class="table-card ${o ? 'is-busy' : ''} ${current ? 'is-current' : ''}" data-table="${esc(t.name)}">
              <span class="t-name">${esc(t.name)}</span>
              ${o ? `<span><span class="t-amount">${money(total)}</span><br><span class="t-state">${App.minutesSince(o.data.openedAt || o.createdAt)} min · ${(o.data.items || []).length} items</span></span>` : '<span class="t-state">Free</span>'}
            </button>`;
          })
          .join('')}</div></div>`;
      })
      .join('');
  }
  const openFor = (table) => S.openOrders.find((o) => o.key === 'table:' + table);

  async function refreshOpenOrders() {
    try {
      S.openOrders = await App.api('orders');
    } catch (e) {
      return;
    }
    App.$('#openCount').textContent = S.openOrders.length;
    renderFloor();
  }

  async function openTable(name) {
    if (S.order.tableName === name && isTableOrder()) {
      setView('menu');
      return;
    }
    await flushSaves();
    const existing = openFor(name);
    // Carry an unsaved counter cart onto a free table ("move to table").
    if (!existing && !S.order.key && S.order.items.length) {
      S.order.orderType = 'dine-in';
      S.order.key = 'table:' + name;
      S.order.tableName = name;
      App.store.del(CART_KEY);
      App.toast(`Order moved to ${name}`);
    } else {
      await stashCurrent();
      if (existing) await loadOpenOrder(existing);
      else {
        S.order = newOrder('dine-in');
        S.order.key = 'table:' + name;
        S.order.tableName = name;
      }
    }
    setView('menu');
    changed();
    searchEl.focus();
  }

  // Puts the current unsaved counter cart on hold so switching never loses it.
  async function stashCurrent() {
    if (S.order.key || !S.order.items.length) return;
    const key = 'hold:' + App.uid();
    const label = S.order.customer ? S.order.customer.name : `Held ${App.time(new Date())}`;
    await App.api('orders', { method: 'PUT', query: { key }, body: { label, data: orderData() } });
    App.store.del(CART_KEY);
    App.toast('Current bill put on hold');
  }
  // Table tabs stay keyed to their table. A recalled held bill becomes the
  // current bill again (and leaves the held list), so edits are never lost.
  async function loadOpenOrder(o) {
    const d = o.data || {};
    const isHold = o.key.startsWith('hold:');
    if (isHold) {
      try {
        await App.api('orders', { method: 'DELETE', query: { key: o.key } });
      } catch (e) {
        App.error(e);
        return;
      }
      refreshOpenOrders();
    }
    S.order = {
      key: isHold ? null : o.key,
      label: o.label,
      orderType: d.orderType || 'counter',
      tableName: d.tableName || '',
      items: (d.items || []).map((i) => ({ lineId: i.lineId || App.uid(), ...i })),
      customer: d.customer || null,
      billDiscount: d.billDiscount || { type: 'amount', value: 0 },
      notes: d.notes || '',
      openedAt: d.openedAt || o.createdAt,
    };
  }

  // ------------------------------------------------------------ cart operations
  function addProduct(p, qty = 1) {
    if (!p) return;
    if (p.trackStock && !settings().allowOversell && p.stock - inCart(p.id) < qty) {
      App.toast(`${p.name} is out of stock`, 'error');
      return;
    }
    let line = S.order.items.find((i) => i.productId === p.id && !i.note && !i.discount && i.price === p.price);
    if (line) line.quantity = App.r2(Number(line.quantity) + qty);
    else {
      line = { lineId: App.uid(), productId: p.id, sku: p.sku, name: p.name, price: p.price, taxRate: p.tax, unit: p.unit, category: p.category, quantity: qty, discount: 0, note: '' };
      S.order.items.push(line);
    }
    S.lastAddedLine = line.lineId;
    if (S.order.orderType === 'dine-in' && !S.order.tableName && settings().enableTables) {
      // Dine-in without a table yet: nudge, but don't block billing.
      App.toast('Tip: pick a table to keep this order open', 'success');
    }
    changed();
  }
  function setQty(lineId, qty) {
    const i = S.order.items.findIndex((l) => l.lineId === lineId);
    if (i < 0) return;
    if (qty <= 0) S.order.items.splice(i, 1);
    else S.order.items[i].quantity = App.r2(qty);
    changed();
  }

  // ------------------------------------------------------------ ticket
  function renderTicket() {
    const o = S.order;
    const types = enabledTypes();
    App.$('#types').innerHTML = types
      .map((t, i) => `<button data-type="${t}" class="${o.orderType === t ? 'active' : ''}" title="${App.ORDER_TYPES[t].label} (Alt ${i + 1})">${icon(App.ORDER_TYPES[t].icon, 'icon-sm')}${App.ORDER_TYPES[t].label}</button>`)
      .join('');
    App.$('#types').style.display = types.length > 1 ? '' : 'none';

    const ctxOrder = App.$('#ctxOrder');
    if (o.orderType === 'dine-in') {
      ctxOrder.className = 'ctx-btn' + (o.tableName ? ' is-set' : '');
      ctxOrder.innerHTML = `${icon('table')}<span class="ctx-text"><small>Table</small><b>${o.tableName ? esc(o.tableName) : 'Choose table'}</b></span>`;
    } else if (o.key && o.key.startsWith('hold:')) {
      ctxOrder.className = 'ctx-btn is-set';
      ctxOrder.innerHTML = `${icon('pause')}<span class="ctx-text"><small>Held order</small><b>${esc(o.label || 'Held')}</b></span>`;
    } else {
      ctxOrder.className = 'ctx-btn';
      ctxOrder.innerHTML = `${icon('layers')}<span class="ctx-text"><small>Open orders</small><b>${S.openOrders.length ? S.openOrders.length + ' waiting' : 'None waiting'}</b></span>`;
    }
    const ctxC = App.$('#ctxCustomer');
    ctxC.className = 'ctx-btn' + (o.customer ? ' is-set' : '');
    ctxC.innerHTML = o.customer
      ? `${icon('user')}<span class="ctx-text"><small>${o.customer.loyaltyPoints ? App.number(o.customer.loyaltyPoints) + ' pts' : esc(o.customer.phone || 'Customer')}</small><b>${esc(o.customer.name)}</b></span>`
      : `${icon('userPlus')}<span class="ctx-text"><small>Customer <span class="kbd">F6</span></small><b>Walk-in</b></span>`;

    const b = bill();
    const paper = App.$('#paper');
    if (!o.items.length) {
      paper.innerHTML = `<div class="ticket-empty">${icon('receipt')}<b>${o.tableName ? 'Table ' + esc(o.tableName) + ' is empty' : 'New order'}</b><span>Tap a product, search, or scan a barcode.</span></div>`;
    } else {
      paper.innerHTML = `
        <div class="ticket-meta"><span>${o.tableName ? 'TABLE ' + esc(o.tableName) : App.orderTypeLabel(o.orderType).toUpperCase()} · ${App.time(o.openedAt)}</span><span>${App.qty(b.itemCount)} item${b.itemCount === 1 ? '' : 's'}</span></div>
        <ul class="lines">${b.lines
          .map(
            (l) => `<li class="line ${l.lineId === S.lastAddedLine ? 'is-new' : ''}" data-line="${l.lineId}">
              <div><div class="line-name">${esc(l.name)}</div>
                <div class="line-sub">${price(l.price)}${l.unit && l.unit !== 'piece' ? '/' + esc(l.unit) : ''}${l.lineDiscount > 0 ? ` · <span class="disc">−${money(l.lineDiscount)}</span>` : ''}${l.note ? ` · <span class="note">${esc(l.note)}</span>` : ''}</div></div>
              <div class="qty" data-stop><button data-dec aria-label="Decrease">${icon('minus', 'icon-sm')}</button><span>${App.qty(l.quantity)}</span><button data-inc aria-label="Increase">${icon('plus', 'icon-sm')}</button></div>
              <div class="line-total">${money(l.gross - l.lineDiscount)}</div>
            </li>`
          )
          .join('')}</ul>
        ${o.notes ? `<div class="ticket-meta" style="font-family:var(--font)"><span>${icon('note', 'icon-sm')} ${esc(o.notes)}</span></div>` : ''}`;
      const newEl = paper.querySelector('.is-new');
      if (newEl) newEl.scrollIntoView({ block: 'nearest' });
      S.lastAddedLine = null;
    }

    const taxLabel = esc(settings().taxLabel || 'Tax');
    App.$('#totals').innerHTML = `
      <div class="t-row"><span>Subtotal</span><span>${money(b.subtotal)}</span></div>
      ${b.discount > 0 ? `<div class="t-row disc"><span>Discount${o.billDiscount.value && o.billDiscount.type === 'percent' ? ' (' + App.number(o.billDiscount.value) + '%)' : ''}</span><span>−${money(b.discount)}</span></div>` : ''}
      ${b.tax > 0 ? `<div class="t-row"><span>${taxLabel}${settings().pricesIncludeTax ? ' (included)' : ''}</span><span>${money(b.tax)}</span></div>` : ''}
      ${b.roundOff ? `<div class="t-row"><span>Round off</span><span>${b.roundOff > 0 ? '+' : '−'}${money(Math.abs(b.roundOff))}</span></div>` : ''}
      <div class="t-row grand"><span>Total</span><span>${money(b.total)}</span></div>`;
    App.$('#payAmt').textContent = money(b.total);
    App.$('#mCount').textContent = `${App.qty(b.itemCount)} item${b.itemCount === 1 ? '' : 's'} · view order`;
    App.$('#mTotal').textContent = money(b.total);
    App.$('#mPay').disabled = !o.items.length;
    App.$('#payBtn').disabled = !o.items.length;
    App.$('#actHold').innerHTML = isTableOrder() ? `${icon('check')}Done` : `${icon('pause')}Hold`;
    App.$('#actHold').title = isTableOrder() ? 'Keep table open and start a new order (F4)' : 'Hold order (F4)';
    App.$('#actDiscount').classList.toggle('btn-soft', !!(o.billDiscount && o.billDiscount.value));
    App.$('#actNote').classList.toggle('btn-soft', !!o.notes);
  }

  App.$('#types').addEventListener('click', (e) => {
    const b = e.target.closest('[data-type]');
    if (b) setOrderType(b.dataset.type);
  });
  function setOrderType(t) {
    if (S.order.orderType === t) return;
    if (isTableOrder() && t !== 'dine-in') {
      App.toast('This order belongs to a table. Use “Done” to start a new one.', 'error');
      return;
    }
    S.order.orderType = t;
    if (t === 'dine-in' && !S.order.tableName && settings().enableTables) setView('floor');
    else if (t !== 'dine-in' && S.view === 'floor') setView('menu');
    changed();
  }
  App.$('#ctxOrder').addEventListener('click', () => {
    if (S.order.orderType === 'dine-in') setView(S.view === 'floor' ? 'menu' : 'floor');
    else showOpenOrders();
  });
  App.$('#ctxCustomer').addEventListener('click', chooseCustomer);
  App.$('#openOrdersBtn').addEventListener('click', showOpenOrders);
  App.$('#allShortcuts').addEventListener('click', (e) => {
    e.preventDefault();
    App.showShortcuts();
  });

  App.$('#paper').addEventListener('click', (e) => {
    const li = e.target.closest('.line');
    if (!li) return;
    const id = li.dataset.line;
    const line = S.order.items.find((l) => l.lineId === id);
    if (e.target.closest('[data-inc]')) return setQty(id, Number(line.quantity) + 1);
    if (e.target.closest('[data-dec]')) return setQty(id, Number(line.quantity) - 1);
    if (e.target.closest('[data-stop]')) return;
    editLine(line);
  });

  function editLine(line) {
    const canPrice = App.can('manager');
    const m = App.modal({
      title: line.name,
      subtitle: `${price(line.price)} each${line.sku ? ' · ' + esc(line.sku) : ''}`,
      size: 'sm',
      body: `<form class="stack" id="lineForm">
        <div class="field"><label>Quantity</label>
          <div class="row"><button type="button" class="btn btn-icon" data-q="-1">${icon('minus')}</button>
          <input class="input num" name="quantity" data-type="number" type="number" step="any" min="0" value="${line.quantity}" style="text-align:center;font-weight:700">
          <button type="button" class="btn btn-icon" data-q="1">${icon('plus')}</button></div></div>
        <div class="form-grid">
          <div class="field"><label>Unit price</label><input class="input num" name="price" data-type="number" type="number" step="0.01" min="0" value="${line.price}" ${canPrice ? '' : 'readonly title="Only managers can change prices"'}></div>
          <div class="field"><label>Line discount</label><input class="input num" name="discount" data-type="number" type="number" step="0.01" min="0" value="${line.discount || ''}" placeholder="0.00"></div>
        </div>
        <div class="field"><label>Note for this item</label><input class="input" name="note" value="${esc(line.note || '')}" placeholder="e.g. less sugar, no onion" maxlength="120"></div>
      </form>`,
      footer: `<button class="btn btn-danger-ghost" data-remove>${icon('trash', 'icon-sm')}Remove</button><span class="spacer"></span><button class="btn" data-close>Cancel</button><button class="btn btn-primary" form="lineForm" type="submit">Save</button>`,
    });
    const qtyIn = m.$('[name=quantity]');
    m.$$('[data-q]').forEach((b) => b.addEventListener('click', () => (qtyIn.value = Math.max(0, App.r2(Number(qtyIn.value) + Number(b.dataset.q))))));
    qtyIn.select();
    m.$('[data-remove]').addEventListener('click', () => {
      setQty(line.lineId, 0);
      m.close();
    });
    m.$('#lineForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const d = App.formData(e.target);
      if (d.quantity <= 0) setQty(line.lineId, 0);
      else {
        Object.assign(line, { quantity: App.r2(d.quantity), price: canPrice ? Math.max(0, d.price) : line.price, discount: Math.max(0, d.discount), note: d.note });
        changed();
      }
      m.close();
    });
  }

  // ------------------------------------------------------------ actions
  App.$('#actDiscount').addEventListener('click', discountDialog);
  App.$('#actNote').addEventListener('click', noteDialog);
  App.$('#actHold').addEventListener('click', hold);
  App.$('#actClear').addEventListener('click', clearOrder);
  App.$('#payBtn').addEventListener('click', pay);
  App.$('#mPay').addEventListener('click', pay);
  App.$('#mOpen').addEventListener('click', () => App.$('.ticket').classList.add('is-open'));
  App.$('#mClose').addEventListener('click', () => App.$('.ticket').classList.remove('is-open'));

  function discountDialog() {
    if (!S.order.items.length) return App.toast('Add items before applying a discount', 'error');
    const bd = S.order.billDiscount || { type: 'amount', value: 0 };
    let type = bd.value ? bd.type || 'percent' : 'percent';
    const m = App.modal({
      title: 'Bill discount',
      subtitle: 'Applied across all items before tax.',
      size: 'sm',
      body: `<div class="stack">
        <div class="segmented full" id="dType"><button data-t="percent">Percent (%)</button><button data-t="amount">Amount (${esc(App.currencySymbol())})</button></div>
        <input class="input tender-input" id="dValue" type="number" step="0.01" min="0" value="${bd.value || ''}" placeholder="0" autofocus>
        <div class="quick-cash" id="dQuick">${[5, 10, 15, 20].map((v) => `<button class="btn" data-v="${v}">${v}%</button>`).join('')}</div>
        <p class="muted small" id="dPreview"></p></div>`,
      footer: `<button class="btn btn-danger-ghost" data-remove>Remove discount</button><span class="spacer"></span><button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-apply>Apply</button>`,
    });
    const val = m.$('#dValue');
    const preview = () => {
      m.$$('#dType button').forEach((b) => b.classList.toggle('active', b.dataset.t === type));
      m.$('#dQuick').style.display = type === 'percent' ? '' : 'none';
      const b = App.calcBill(S.order.items, { type, value: Number(val.value) || 0 }, settings());
      m.$('#dPreview').textContent = `Customer saves ${money(b.discount)} · new total ${money(b.total)}`;
    };
    m.$('#dType').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) {
        type = b.dataset.t;
        preview();
      }
    });
    m.$('#dQuick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-v]');
      if (b) {
        val.value = b.dataset.v;
        apply();
      }
    });
    val.addEventListener('input', preview);
    const apply = () => {
      const v = Math.max(0, Number(val.value) || 0);
      if (type === 'percent' && v > 100) return App.toast('Percent discount cannot exceed 100%', 'error');
      S.order.billDiscount = { type, value: v };
      changed();
      m.close();
    };
    val.addEventListener('keydown', (e) => e.key === 'Enter' && apply());
    m.$('[data-apply]').addEventListener('click', apply);
    m.$('[data-remove]').addEventListener('click', () => {
      S.order.billDiscount = { type: 'amount', value: 0 };
      changed();
      m.close();
    });
    preview();
  }

  async function noteDialog() {
    const note = await App.confirm({ title: 'Order note', confirmText: 'Save note', input: { label: 'Printed on the receipt and kitchen copy', value: S.order.notes, placeholder: 'e.g. Deliver to gate 2, birthday candles', fallback: '' } });
    if (note === false) return;
    S.order.notes = note;
    changed();
  }

  async function hold() {
    if (isTableOrder()) {
      persist();
      await flushSaves();
      App.toast(`${S.order.tableName} saved`);
      S.order = newOrder('dine-in');
      if (settings().enableTables) setView('floor');
      changed();
      return;
    }
    if (!S.order.items.length) return App.toast('Nothing to hold yet', 'error');
    const label = await App.confirm({
      title: 'Hold this order',
      confirmText: 'Hold',
      input: { label: 'Name or reference (optional)', value: S.order.customer ? S.order.customer.name : '', placeholder: 'e.g. Blue jacket, Token 14', fallback: `Held ${App.time(new Date())}` },
    });
    if (label === false) return;
    const key = 'hold:' + App.uid();
    try {
      await App.api('orders', { method: 'PUT', query: { key }, body: { label, data: orderData() } });
      App.toast(`Order “${label}” is on hold`);
      App.store.del(CART_KEY);
      S.order = newOrder(S.order.orderType);
      changed();
      refreshOpenOrders();
    } catch (e) {
      App.error(e);
    }
  }

  async function clearOrder() {
    if (!S.order.items.length && !S.order.key) return;
    const isOpen = !!S.order.key;
    const ok = await App.confirm({
      title: isOpen ? 'Cancel this open order?' : 'Clear the bill?',
      message: isOpen ? `${esc(S.order.tableName || S.order.label)} will be closed without payment and its items removed.` : 'All items on this bill will be removed.',
      confirmText: isOpen ? 'Cancel order' : 'Clear bill',
      danger: true,
    });
    if (!ok) return;
    if (isOpen) {
      pending.delete(S.order.key);
      try {
        await App.api('orders', { method: 'DELETE', query: { key: S.order.key } });
      } catch (e) {
        return App.error(e);
      }
      refreshOpenOrders();
    }
    S.order = newOrder(S.order.orderType);
    App.store.del(CART_KEY);
    changed();
  }

  function showOpenOrders() {
    const orders = S.openOrders;
    const m = App.modal({
      title: 'Open orders',
      subtitle: 'Running table tabs and held bills, shared across all tills.',
      drawer: true,
      body: orders.length
        ? `<div class="result-list" style="max-height:none">${orders
            .map((o) => {
              const d = o.data || {};
              const b = App.calcBill(d.items || [], d.billDiscount, settings());
              const isTable = o.key.startsWith('table:');
              return `<div class="result" data-key="${esc(o.key)}">
                <span class="monogram" style="--tile:${isTable ? 'var(--brand)' : 'var(--amber)'}">${icon(isTable ? 'table' : 'pause')}</span>
                <div class="grow"><b>${esc(isTable ? 'Table ' + o.label : o.label)}</b><small>${(d.items || []).length} items · ${App.minutesSince(d.openedAt || o.createdAt)} min · ${esc(o.userName || '')}</small></div>
                <b class="num">${money(b.total)}</b>
              </div>`;
            })
            .join('')}</div>`
        : `<div class="empty">${icon('layers')}<h3>No open orders</h3><p>Held bills and running table tabs will show up here.</p></div>`,
    });
    m.body.addEventListener('click', async (e) => {
      const r = e.target.closest('[data-key]');
      if (!r) return;
      const o = S.openOrders.find((x) => x.key === r.dataset.key);
      m.close();
      if (S.order.key === o.key) return;
      await flushSaves();
      await stashCurrent();
      await loadOpenOrder(o);
      setView('menu');
      changed();
    });
  }

  // ------------------------------------------------------------ customers
  function chooseCustomer() {
    const m = App.modal({
      title: 'Customer',
      subtitle: 'Search by phone or name, or add a new customer.',
      body: `<div class="stack">
        <div class="input-wrap">${icon('search')}<input class="input" id="cq" placeholder="Phone number or name" autofocus autocomplete="off"></div>
        <div class="result-list" id="cres"></div>
        <form id="cnew" class="card card-pad stack hidden" style="background:var(--surface-2)">
          <h3>New customer</h3>
          <div class="form-grid"><div class="field"><label>Name</label><input class="input" name="name" required></div>
          <div class="field"><label>Phone</label><input class="input" name="phone" inputmode="tel"></div></div>
          <div class="row"><span class="spacer"></span><button class="btn btn-primary" type="submit">Add & select</button></div>
        </form></div>`,
      footer: `${S.order.customer ? '<button class="btn btn-danger-ghost" data-remove>Remove from bill</button>' : ''}<span class="spacer"></span><button class="btn" data-new>${icon('userPlus', 'icon-sm')}New customer</button>`,
    });
    const q = m.$('#cq');
    const res = m.$('#cres');
    let results = [];
    const select = (c) => {
      S.order.customer = { id: c.id, name: c.name, phone: c.phone, loyaltyPoints: c.loyaltyPoints };
      changed();
      m.close();
      App.toast(`${c.name} added to the bill`);
    };
    const search = App.debounce(async () => {
      const term = q.value.trim();
      try {
        results = await App.api('customers', { query: { q: term } });
      } catch (e) {
        return App.error(e);
      }
      results = results.slice(0, 8);
      res.innerHTML = results.length
        ? results
            .map(
              (c, i) => `<div class="result ${i === 0 ? 'active' : ''}" data-i="${i}"><span class="avatar">${esc(App.initials(c.name))}</span>
              <div class="grow"><b>${esc(c.name)}</b><small>${esc(c.phone || 'No phone')} · ${c.visits} visits · ${App.number(c.loyaltyPoints)} pts</small></div></div>`
            )
            .join('')
        : `<p class="muted small" style="padding:8px 4px">No customer found${term ? ' for “' + esc(term) + '”' : ''}.</p>`;
      if (!results.length && term) prefillNew(term);
    }, 220);
    const prefillNew = (term) => {
      const f = m.$('#cnew');
      f.classList.remove('hidden');
      if (/^[\d+\s-]{5,}$/.test(term)) f.phone.value = term;
      else f.name.value = term;
    };
    q.addEventListener('input', search);
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && results[0]) select(results[0]);
    });
    res.addEventListener('click', (e) => {
      const r = e.target.closest('[data-i]');
      if (r) select(results[+r.dataset.i]);
    });
    m.$('[data-new]').addEventListener('click', () => {
      prefillNew(q.value.trim());
      m.$('#cnew').name.focus();
    });
    m.$('[data-remove]')?.addEventListener('click', () => {
      S.order.customer = null;
      changed();
      m.close();
    });
    m.$('#cnew').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const c = await App.busy(e.target.querySelector('[type=submit]'), () => App.api('customers', { method: 'POST', body: App.formData(e.target) }));
        select(c);
      } catch (ex) {
        App.error(ex);
      }
    });
    search();
  }

  // ------------------------------------------------------------ payment
  function quickCash(amount) {
    const steps = App.session.settings.currency === 'INR' ? [10, 50, 100, 500, 2000] : [1, 5, 10, 20, 50, 100];
    const out = new Set();
    steps.forEach((s) => {
      const v = Math.ceil(amount / s) * s;
      if (v > amount) out.add(v);
    });
    return [...out].sort((a, b) => a - b).slice(0, 3);
  }

  async function pay() {
    if (!S.order.items.length) return;
    if (settings().askCustomer && !S.order.customer) {
      App.toast('Add a customer to this bill first', 'error');
      return chooseCustomer();
    }
    const b = bill();
    const total = b.total;
    const methods = App.list('paymentMethods').map((x) => x.name);
    if (!methods.length) methods.push('Cash');
    let method = methods[0];
    let tenders = [];
    const paid = () => App.r2(tenders.reduce((s, t) => s + t.amount, 0));
    const remaining = () => Math.max(0, App.r2(total - paid()));

    const m = App.modal({
      size: 'lg',
      body: `<div class="pay">
        <div class="pay-left">
          <div class="row" style="justify-content:space-between;align-items:flex-start">
            <div class="due"><small id="dueLabel">Amount due</small><b id="due">${money(total)}</b></div>
            <button class="btn btn-ghost btn-icon btn-sm" data-close aria-label="Close">${icon('x')}</button>
          </div>
          <div><div class="label" style="margin-bottom:8px">Payment method</div>
            <div class="methods" id="methods">${methods.map((x, i) => `<button class="method" data-m="${esc(x)}">${icon(App.methodIcon(x))}${esc(x)}${i < 9 ? `<span class="kbd" style="margin-left:2px">${i + 1}</span>` : ''}</button>`).join('')}</div></div>
          <div><div class="label" style="margin-bottom:8px">Amount received</div>
            <input class="input tender-input" id="tender" inputmode="decimal" autocomplete="off"></div>
          <div class="quick-cash" id="quick"></div>
          <div class="keypad" id="keypad">${['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '⌫'].map((k) => `<button type="button" data-k="${k}">${k}</button>`).join('')}</div>
        </div>
        <div class="pay-right">
          <h3>${esc(S.order.tableName ? 'Table ' + S.order.tableName : App.orderTypeLabel(S.order.orderType))}${S.order.customer ? ' · ' + esc(S.order.customer.name) : ''}</h3>
          <div class="pay-summary" style="border-top:0;padding-top:0">
            <div class="row"><span class="muted">Items</span><b>${App.qty(b.itemCount)}</b></div>
            <div class="row"><span class="muted">Subtotal</span><b>${money(b.subtotal)}</b></div>
            ${b.discount ? `<div class="row"><span class="muted">Discount</span><b>−${money(b.discount)}</b></div>` : ''}
            ${b.tax ? `<div class="row"><span class="muted">${esc(settings().taxLabel || 'Tax')}</span><b>${money(b.tax)}</b></div>` : ''}
            <div class="row"><span>Total</span><b style="font-size:16px">${money(total)}</b></div>
          </div>
          <div class="tenders" id="tenders"></div>
          <div class="spacer"></div>
          <div id="changeBox"></div>
          <button class="btn btn-primary btn-lg btn-block" id="complete">Complete sale <span class="kbd">Enter</span></button>
          <button class="btn btn-ghost btn-sm" id="addTender">${icon('plus', 'icon-sm')}Split: add this payment</button>
        </div></div>`,
    });
    m.body.style.padding = '0';
    const tenderIn = m.$('#tender');

    const render = () => {
      const rem = remaining();
      m.$$('#methods .method').forEach((x) => x.classList.toggle('active', x.dataset.m === method));
      m.$('#dueLabel').textContent = tenders.length ? 'Remaining' : 'Amount due';
      m.$('#due').textContent = money(rem);
      m.$('#tenders').innerHTML = tenders
        .map((t, i) => `<div class="tender">${icon(App.methodIcon(t.method), 'icon-sm')}<span>${esc(t.method)}</span><b>${money(t.amount)}</b><button class="btn btn-ghost btn-icon btn-sm" data-rm="${i}" aria-label="Remove">${icon('x', 'icon-sm')}</button></div>`)
        .join('');
      const isCash = /cash/i.test(method);
      m.$('#quick').innerHTML = isCash
        ? [`<button class="btn" data-amt="${rem}">Exact</button>`, ...quickCash(rem).map((v) => `<button class="btn" data-amt="${v}">${price(v)}</button>`)].join('')
        : `<button class="btn" data-amt="${rem}">Full amount ${money(rem)}</button>`;
      const entered = Number(tenderIn.value) || 0;
      const change = App.r2(entered - rem);
      const box = m.$('#changeBox');
      if (entered && change > 0 && isCash) box.innerHTML = `<div class="change-box"><span>Change to give</span><b>${money(change)}</b></div>`;
      else if (entered && change < 0) box.innerHTML = `<div class="change-box is-short"><span>Still due after this</span><b>${money(-change)}</b></div>`;
      else box.innerHTML = '';
      m.$('#complete').textContent = '';
      m.$('#complete').innerHTML = entered && entered < rem ? `Add ${esc(method)} payment <span class="kbd">Enter</span>` : `Complete sale <span class="kbd">Enter</span>`;
    };
    const setMethod = (x) => {
      method = x;
      tenderIn.value = remaining();
      render();
      tenderIn.select();
    };
    const addTender = () => {
      let amt = App.r2(Number(tenderIn.value) || 0);
      const rem = remaining();
      if (amt <= 0) return false;
      if (amt > rem && !/cash/i.test(method)) amt = rem; // only cash can exceed (change)
      tenders.push({ method, amount: amt });
      tenderIn.value = remaining() || '';
      render();
      return true;
    };
    const complete = async () => {
      if (tenderIn.value && remaining() > 0) addTender();
      if (remaining() > 0) {
        tenderIn.focus();
        return App.toast(`${money(remaining())} still due`, 'error');
      }
      const btn = m.$('#complete');
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner"></span> Saving…';
      // The sale closes this tab server-side; a queued save must not re-create it.
      if (S.order.key) pending.delete(S.order.key);
      try {
        const sale = await App.api('sales', {
          method: 'POST',
          body: {
            items: S.order.items.map((i) => ({ productId: i.productId, sku: i.sku, name: i.name, price: i.price, quantity: i.quantity, discount: i.discount, taxRate: i.taxRate, note: i.note })),
            billDiscount: S.order.billDiscount,
            customerId: S.order.customer ? S.order.customer.id : null,
            orderType: S.order.orderType,
            tableName: S.order.tableName,
            notes: S.order.notes,
            payments: tenders,
            openOrderKey: S.order.key,
          },
        });
        afterSale(sale, m);
      } catch (e) {
        btn.disabled = false;
        render();
        App.error(e);
      }
    };

    m.$('#methods').addEventListener('click', (e) => {
      const x = e.target.closest('[data-m]');
      if (x) setMethod(x.dataset.m);
    });
    m.$('#quick').addEventListener('click', (e) => {
      const x = e.target.closest('[data-amt]');
      if (!x) return;
      tenderIn.value = x.dataset.amt;
      render();
      if (Number(x.dataset.amt) >= remaining()) complete();
    });
    m.$('#keypad').addEventListener('click', (e) => {
      const k = e.target.closest('[data-k]');
      if (!k) return;
      const v = k.dataset.k;
      if (!tenderIn.dataset.typed) tenderIn.value = '';
      tenderIn.dataset.typed = '1';
      if (v === '⌫') tenderIn.value = tenderIn.value.slice(0, -1);
      else if (v === '.' && tenderIn.value.includes('.')) return;
      else tenderIn.value += v;
      render();
    });
    m.$('#tenders').addEventListener('click', (e) => {
      const x = e.target.closest('[data-rm]');
      if (!x) return;
      tenders.splice(+x.dataset.rm, 1);
      tenderIn.value = remaining();
      render();
    });
    tenderIn.addEventListener('input', () => {
      tenderIn.dataset.typed = '1';
      render();
    });
    m.$('#addTender').addEventListener('click', () => {
      if (!addTender()) App.toast('Enter an amount first', 'error');
      tenderIn.focus();
    });
    m.$('#complete').addEventListener('click', complete);
    m.el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        complete();
      } else if (/^[1-9]$/.test(e.key) && e.altKey) {
        const x = methods[+e.key - 1];
        if (x) setMethod(x);
      } else if (/^F[1-9]$/.test(e.key)) e.preventDefault();
    });
    m.el.addEventListener('keydown', (e) => {
      // Number keys pick a method when focus isn't in the amount box.
      if (e.target !== tenderIn && /^[1-9]$/.test(e.key) && methods[+e.key - 1]) setMethod(methods[+e.key - 1]);
    });
    setMethod(method);
  }

  function afterSale(sale, payModal) {
    // Local stock update so tiles stay accurate without a reload.
    sale.items.forEach((it) => {
      const p = S.byId.get(it.productId);
      if (p && p.trackStock) p.stock = App.r2(p.stock - it.quantity);
    });
    const type = S.order.orderType;
    S.order = newOrder(type === 'dine-in' ? 'dine-in' : type);
    App.store.del(CART_KEY);
    changed();
    refreshOpenOrders();

    payModal.dismissible = true;
    payModal.el.classList.replace('modal-lg', 'modal-sm');
    payModal.body.innerHTML = `<div class="done">
      <div class="done-check">${icon('check')}</div>
      <h2>Payment received</h2>
      <p class="muted">${esc(sale.invoiceNumber)} · ${money(sale.total)} · ${esc(sale.paymentMethod)}${sale.pointsEarned ? ` · +${sale.pointsEarned} points for ${esc(sale.customerName)}` : ''}</p>
      ${sale.changeDue > 0 ? `<div style="margin:10px 0 4px" class="muted">Change to give</div><div class="change-big">${money(sale.changeDue)}</div>` : ''}
      <div class="row" style="margin-top:18px;gap:10px">
        <button class="btn btn-lg" data-print>${icon('printer')}Print receipt <span class="kbd">P</span></button>
        <button class="btn btn-primary btn-lg" data-next>New sale <span class="kbd">Enter</span></button>
      </div></div>`;
    const next = () => {
      payModal.close();
      if (type === 'dine-in' && settings().enableTables) setView('floor');
      searchEl.focus();
    };
    payModal.$('[data-print]').addEventListener('click', () => App.printReceipt(sale));
    payModal.$('[data-next]').addEventListener('click', next);
    payModal.el.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' || e.key === 'Tab') return;
        // The payment form is gone: keep its key handlers from firing.
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          next();
        } else if (e.key.toLowerCase() === 'p') App.printReceipt(sale);
      },
      true
    );
    payModal.$('[data-next]').focus();
    if (settings().autoPrint) App.printReceipt(sale);
  }

  // ------------------------------------------------------------ shortcuts
  App.onKey((e) => {
    const typing = App.isTyping(e);
    if ((e.key === '/' && !typing) || e.key === 'F2') {
      e.preventDefault();
      setView('menu');
      searchEl.focus();
      searchEl.select();
      return true;
    }
    if (e.key === 'F4') return e.preventDefault(), hold(), true;
    if (e.key === 'F6') return e.preventDefault(), chooseCustomer(), true;
    if (e.key === 'F8') return e.preventDefault(), discountDialog(), true;
    if (e.key === 'F9' || (e.key === 'Enter' && (e.ctrlKey || e.metaKey))) return e.preventDefault(), pay(), true;
    if (e.altKey && /^[1-4]$/.test(e.key)) {
      const t = enabledTypes()[+e.key - 1];
      if (t) setOrderType(t);
      e.preventDefault();
      return true;
    }
  });

  // ------------------------------------------------------------ start
  const saved = App.store.get(CART_KEY);
  S.order = saved && saved.items && !saved.key ? saved : newOrder();
  renderTicket();
  App.$('#tiles').innerHTML = Array.from({ length: 12 }, () => '<div class="skeleton" style="height:112px;border-radius:14px"></div>').join('');
  try {
    await Promise.all([loadProducts(), refreshOpenOrders()]);
  } catch (e) {
    App.error(e);
  }
  renderTicket();
  searchEl.focus();
  setInterval(refreshOpenOrders, 20000);
  setInterval(() => loadProducts().catch(() => {}), 120000);
})();
