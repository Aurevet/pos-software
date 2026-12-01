/* simplepos — inventory */
(async function () {
  'use strict';
  const { esc, money, icon } = App;
  await App.boot({ title: 'Inventory', role: 'manager' });

  const REASONS = {
    opening: ['Opening stock', ''],
    sale: ['Sale', ''],
    refund: ['Refund', 'badge-info'],
    restock: ['Received', 'badge-success'],
    adjustment: ['Count / adjust', 'badge-brand'],
    damage: ['Damaged / waste', 'badge-danger'],
    return: ['Returned to supplier', 'badge-warning'],
  };

  const view = App.$('#view');
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Inventory</h1><p>Stock levels for tracked items, and every movement in and out.</p></div>
      <button class="btn" id="export">${icon('download', 'icon-sm')}Export stock</button>
    </div>
    <div class="grid grid-4" id="stats"></div>
    <div class="card">
      <div class="tabs" style="padding:0 12px"><button class="active" data-tab="levels">${icon('boxes', 'icon-sm')}Stock levels</button><button data-tab="history">${icon('history', 'icon-sm')}Movement history</button></div>
      <div id="tab"></div>
    </div>`;

  let products = [];
  let tab = 'levels';
  const F = { q: '', status: ['low', 'out'].includes(new URLSearchParams(location.search).get('f')) ? new URLSearchParams(location.search).get('f') : '' };

  async function load() {
    try {
      products = (await App.api('products')).filter((p) => p.trackStock);
      renderStats();
      renderTab();
    } catch (e) {
      App.error(e);
    }
  }
  const state = (p) => (p.stock <= 0 ? 'out' : p.stock <= p.minStock ? 'low' : 'ok');

  function renderStats() {
    const cost = products.reduce((s, p) => s + Math.max(0, p.stock) * p.cost, 0);
    const retail = products.reduce((s, p) => s + Math.max(0, p.stock) * p.price, 0);
    const low = products.filter((p) => state(p) === 'low').length;
    const out = products.filter((p) => state(p) === 'out').length;
    App.$('#stats').innerHTML = `
      <div class="card stat"><div class="stat-label">${icon('boxes', 'icon-sm')}Stock value (cost)</div><div class="stat-value">${money(cost)}</div><div class="stat-foot">${products.length} tracked items</div></div>
      <div class="card stat"><div class="stat-label">${icon('tag', 'icon-sm')}Retail value</div><div class="stat-value">${money(retail)}</div><div class="stat-foot">Potential margin ${money(retail - cost)}</div></div>
      <div class="card stat"><div class="stat-label">${icon('alert', 'icon-sm')}Low stock</div><div class="stat-value">${low}</div><div class="stat-foot"><a href="#" data-f="low">Show items</a></div></div>
      <div class="card stat"><div class="stat-label">${icon('x', 'icon-sm')}Out of stock</div><div class="stat-value">${out}</div><div class="stat-foot"><a href="#" data-f="out">Show items</a></div></div>`;
  }
  App.$('#stats').addEventListener('click', (e) => {
    const a = e.target.closest('[data-f]');
    if (!a) return;
    e.preventDefault();
    F.status = a.dataset.f;
    tab = 'levels';
    renderTab();
  });

  App.$('.tabs').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tab]');
    if (!b) return;
    tab = b.dataset.tab;
    renderTab();
  });

  function renderTab() {
    App.$$('.tabs [data-tab]').forEach((b) => b.classList.toggle('active', b.dataset.tab === tab));
    if (tab === 'levels') renderLevels();
    else renderHistory();
  }

  function renderLevels() {
    App.$('#tab').innerHTML = `
      <div class="toolbar">
        <div class="input-wrap">${icon('search')}<input class="input" id="q" type="search" placeholder="Search products" value="${esc(F.q)}"></div>
        <select class="select" id="st"><option value="">All tracked items</option><option value="low">Low stock</option><option value="out">Out of stock</option></select>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Product</th><th class="r">In stock</th><th class="r">Alert at</th><th>Status</th><th class="r">Value (cost)</th><th></th></tr></thead>
        <tbody id="rows"></tbody></table></div>`;
    App.$('#st').value = F.status;
    const draw = () => {
      const q = F.q.toLowerCase();
      const list = products
        .filter((p) => (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)) && (!F.status || state(p) === F.status))
        .sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock));
      App.$('#rows').innerHTML = list.length
        ? list
            .map((p) => {
              const s = state(p);
              return `<tr>
            <td><div class="cell-main"><span class="monogram" style="--tile:${esc(App.categoryColor(p.category))}">${esc(App.initials(p.name))}</span><div><b>${esc(p.name)}</b><small class="mono">${esc(p.sku)}</small></div></div></td>
            <td class="r num strong">${App.qty(p.stock)} <span class="muted" style="font-weight:400">${esc(p.unit)}</span></td>
            <td class="r num">${App.qty(p.minStock)}</td>
            <td>${s === 'out' ? '<span class="badge badge-danger"><span class="dot"></span>Out of stock</span>' : s === 'low' ? '<span class="badge badge-warning"><span class="dot"></span>Low</span>' : '<span class="badge badge-success"><span class="dot"></span>In stock</span>'}</td>
            <td class="r num">${money(Math.max(0, p.stock) * p.cost)}</td>
            <td class="r"><button class="btn btn-sm" data-adjust="${p.id}">${icon('edit', 'icon-sm')}Adjust</button></td></tr>`;
            })
            .join('')
        : `<tr><td colspan="6"><div class="empty">${icon('boxes')}<h3>${products.length ? 'Nothing here' : 'No tracked products'}</h3><p>${products.length ? 'No items match this filter.' : 'Turn on “Track stock” for a product to manage its inventory here.'}</p></div></td></tr>`;
    };
    App.$('#q').addEventListener('input', (e) => {
      F.q = e.target.value.trim();
      draw();
    });
    App.$('#st').addEventListener('change', (e) => {
      F.status = e.target.value;
      draw();
    });
    App.$('#rows').addEventListener('click', (e) => {
      const b = e.target.closest('[data-adjust]');
      if (b) adjust(products.find((p) => p.id === b.dataset.adjust));
    });
    draw();
  }

  async function renderHistory() {
    App.$('#tab').innerHTML = `
      <div class="toolbar"><select class="select" id="reason"><option value="">All movements</option>${Object.entries(REASONS)
        .map(([k, [l]]) => `<option value="${k}">${l}</option>`)
        .join('')}</select><span class="muted small">Latest 200 movements</span></div>
      <div class="table-wrap"><table class="table"><thead><tr><th>When</th><th>Product</th><th class="r">Change</th><th class="r">After</th><th>Reason</th><th>Reference / note</th><th>By</th></tr></thead><tbody id="hrows"><tr><td colspan="7"><div class="skeleton" style="height:200px"></div></td></tr></tbody></table></div>`;
    const draw = async () => {
      try {
        const rows = await App.api('stock', { query: { reason: App.$('#reason').value, limit: 200 } });
        App.$('#hrows').innerHTML = rows.length
          ? rows
              .map((r) => {
                const [label, cls] = REASONS[r.reason] || [r.reason, ''];
                return `<tr><td class="small">${App.dateTime(r.createdAt)}</td><td><b>${esc(r.productName)}</b><br><small class="muted mono">${esc(r.sku)}</small></td>
              <td class="r num strong" style="color:${r.delta > 0 ? 'var(--success)' : 'var(--danger)'}">${r.delta > 0 ? '+' : '−'}${App.qty(Math.abs(r.delta))}</td>
              <td class="r num">${App.qty(r.stockAfter)}</td><td><span class="badge ${cls}">${esc(label)}</span></td>
              <td class="small">${esc(r.reference)}${r.reference && r.note ? ' · ' : ''}<span class="muted">${esc(r.note)}</span></td><td class="small">${esc(r.userName)}</td></tr>`;
              })
              .join('')
          : `<tr><td colspan="7"><div class="empty">${icon('history')}<h3>No movements yet</h3></div></td></tr>`;
      } catch (e) {
        App.error(e);
      }
    };
    App.$('#reason').addEventListener('change', draw);
    draw();
  }

  function adjust(p) {
    let mode = 'restock';
    const m = App.modal({
      title: `Adjust stock · ${p.name}`,
      subtitle: `Currently <b>${App.qty(p.stock)} ${esc(p.unit)}</b> in stock`,
      body: `<div class="stack">
        <div class="segmented full" id="mode"><button data-m="restock">${icon('plus', 'icon-sm')}Receive</button><button data-m="remove">${icon('minus', 'icon-sm')}Remove</button><button data-m="count">${icon('check', 'icon-sm')}Stock count</button></div>
        <div class="field"><label id="qtyLabel">Quantity received</label><input class="input tender-input" id="qty" type="number" step="any" min="0" autofocus></div>
        <div class="field" id="reasonField"><label>Reason</label><select class="select" id="reason"><option value="damage">Damaged / waste</option><option value="return">Returned to supplier</option><option value="adjustment">Other correction</option></select></div>
        <div class="field"><label>Note <span class="muted">(optional)</span></label><input class="input" id="note" placeholder="e.g. Supplier invoice #, batch"></div>
        <div class="card card-pad row" style="background:var(--surface-2)"><span class="muted">New stock level</span><span class="spacer"></span><b class="num" style="font-size:20px" id="preview">${App.qty(p.stock)}</b></div>
      </div>`,
      footer: `<button class="btn" data-close>Cancel</button><button class="btn btn-primary" data-save>Save</button>`,
    });
    const qty = m.$('#qty');
    const sync = () => {
      m.$$('#mode button').forEach((b) => b.classList.toggle('active', b.dataset.m === mode));
      m.$('#qtyLabel').textContent = mode === 'restock' ? 'Quantity received' : mode === 'remove' ? 'Quantity to remove' : 'Counted quantity on shelf';
      m.$('#reasonField').style.display = mode === 'remove' ? '' : 'none';
      const v = Number(qty.value) || 0;
      const next = mode === 'restock' ? p.stock + v : mode === 'remove' ? p.stock - v : qty.value === '' ? p.stock : v;
      m.$('#preview').textContent = App.qty(next);
    };
    m.$('#mode').addEventListener('click', (e) => {
      const b = e.target.closest('[data-m]');
      if (b) {
        mode = b.dataset.m;
        sync();
        qty.focus();
      }
    });
    qty.addEventListener('input', sync);
    const save = async () => {
      if (qty.value === '' || Number(qty.value) < 0) return App.toast('Enter a quantity', 'error');
      const v = Number(qty.value);
      const body = { id: p.id, note: m.$('#note').value.trim() };
      if (mode === 'restock') Object.assign(body, { delta: v, reason: 'restock' });
      else if (mode === 'remove') Object.assign(body, { delta: -v, reason: m.$('#reason').value });
      else Object.assign(body, { count: v, reason: 'adjustment', note: body.note || 'Stock count' });
      try {
        const updated = await App.busy(m.$('[data-save]'), () => App.api('products', { method: 'POST', query: { action: 'adjust' }, body }));
        Object.assign(p, updated);
        m.close();
        renderStats();
        renderTab();
        App.toast(`${p.name}: ${App.qty(p.stock)} ${p.unit} in stock`);
      } catch (e) {
        App.error(e);
      }
    };
    qty.addEventListener('keydown', (e) => e.key === 'Enter' && save());
    m.$('[data-save]').addEventListener('click', save);
    sync();
  }

  App.$('#export').addEventListener('click', () =>
    App.downloadCSV(`stock_${App.today()}.csv`, [
      ['Product', 'SKU', 'Unit', 'In stock', 'Alert at', 'Cost', 'Stock value'],
      ...products.map((p) => [p.name, p.sku, p.unit, p.stock, p.minStock, p.cost, App.r2(Math.max(0, p.stock) * p.cost)]),
    ])
  );

  await load();
  const adj = new URLSearchParams(location.search).get('adjust');
  if (adj) {
    const p = products.find((x) => x.id === adj);
    if (p) adjust(p);
  }
})();
