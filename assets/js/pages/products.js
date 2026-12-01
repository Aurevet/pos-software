/* simplepos — product catalogue */
(async function () {
  'use strict';
  const { esc, money, price, icon } = App;
  await App.boot({ title: 'Products', role: 'manager' });

  const view = App.$('#view');
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Products</h1><p>Your menu and catalogue: prices, tax, barcodes and stock tracking.</p></div>
      <div class="row">
        <button class="btn" id="import">${icon('upload', 'icon-sm')}Import</button>
        <button class="btn" id="export">${icon('download', 'icon-sm')}Export</button>
        <button class="btn btn-primary" id="add">${icon('plus', 'icon-sm')}Add product</button>
      </div>
    </div>
    <div class="card">
      <div class="toolbar">
        <div class="input-wrap">${icon('search')}<input class="input" id="q" type="search" placeholder="Search name, SKU or barcode"></div>
        <select class="select" id="cat"></select>
        <select class="select" id="status">
          <option value="">All products</option><option value="active">On sale</option><option value="hidden">Hidden</option>
          <option value="low">Low stock</option><option value="out">Out of stock</option>
        </select>
        <span class="spacer"></span><span class="muted small" id="count"></span>
      </div>
      <div class="table-wrap"><table class="table">
        <thead><tr><th>Product</th><th>Category</th><th class="r">Price</th><th class="r">Margin</th><th class="r">Stock</th><th class="r">Tax</th><th>On sale</th></tr></thead>
        <tbody id="rows"></tbody></table></div>
    </div>`;

  let products = [];
  const F = { q: '', cat: '', status: '' };

  function renderCatFilter() {
    App.$('#cat').innerHTML = `<option value="">All categories</option>` + App.list('categories').map((c) => `<option value="${esc(c.name)}">${esc(c.label || c.name)}</option>`).join('');
    App.$('#cat').value = F.cat;
  }
  async function load() {
    try {
      products = await App.api('products');
      render();
    } catch (e) {
      App.error(e);
    }
  }
  const stockOf = (p) => (!p.trackStock ? 'none' : p.stock <= 0 ? 'out' : p.stock <= p.minStock ? 'low' : 'ok');

  function render() {
    const q = F.q.toLowerCase();
    const list = products.filter((p) => {
      if (q && !(p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q))) return false;
      if (F.cat && p.category !== F.cat) return false;
      if (F.status === 'active' && !p.active) return false;
      if (F.status === 'hidden' && p.active) return false;
      if (F.status === 'low' && stockOf(p) !== 'low') return false;
      if (F.status === 'out' && stockOf(p) !== 'out') return false;
      return true;
    });
    App.$('#count').textContent = `${list.length} of ${products.length}`;
    App.$('#rows').innerHTML = list.length
      ? list
          .map((p) => {
            const margin = p.price > 0 && p.cost > 0 ? Math.round(((p.price - p.cost) / p.price) * 100) : null;
            const st = stockOf(p);
            return `<tr class="clickable" data-id="${p.id}">
            <td><div class="cell-main"><span class="monogram" style="--tile:${esc(App.categoryColor(p.category))}">${esc(App.initials(p.name))}</span>
              <div class="grow"><b class="truncate">${esc(p.name)}</b><small class="mono">${esc(p.sku)}${p.barcode ? ' · ' + esc(p.barcode) : ''}</small></div></div></td>
            <td><span class="row" style="gap:6px"><span class="chip-dot" style="background:${esc(App.categoryColor(p.category))}"></span>${esc(App.categoryLabel(p.category))}</span></td>
            <td class="r num strong">${money(p.price)}</td>
            <td class="r num">${margin === null ? '<span class="muted">—</span>' : `${margin}%`}</td>
            <td class="r">${st === 'none' ? '<span class="muted small">Not tracked</span>' : `<span class="badge ${st === 'out' ? 'badge-danger' : st === 'low' ? 'badge-warning' : ''}">${App.qty(p.stock)} ${esc(p.unit)}</span>`}</td>
            <td class="r num">${App.number(p.tax)}%</td>
            <td data-stop><label class="switch" title="${p.active ? 'Shown on the billing screen' : 'Hidden from billing'}"><input type="checkbox" data-toggle="${p.id}" ${p.active ? 'checked' : ''}><span class="track"></span></label></td></tr>`;
          })
          .join('')
      : `<tr><td colspan="7"><div class="empty">${icon('box')}<h3>${products.length ? 'No products match' : 'No products yet'}</h3><p>${products.length ? 'Clear the filters to see everything.' : 'Add products one by one, or import a CSV file.'}</p>${products.length ? '' : '<button class="btn btn-primary" data-first>Add your first product</button>'}</div></td></tr>`;
  }

  App.$('#rows').addEventListener('click', (e) => {
    if (e.target.closest('[data-first]')) return edit();
    if (e.target.closest('[data-stop]')) return;
    const tr = e.target.closest('[data-id]');
    if (tr) edit(products.find((p) => p.id === tr.dataset.id));
  });
  App.$('#rows').addEventListener('change', async (e) => {
    const t = e.target.closest('[data-toggle]');
    if (!t) return;
    try {
      const updated = await App.api('products', { method: 'PUT', query: { id: t.dataset.toggle }, body: { active: t.checked } });
      products[products.findIndex((p) => p.id === updated.id)] = updated;
      App.toast(`${updated.name} ${updated.active ? 'is on sale' : 'hidden from billing'}`);
    } catch (ex) {
      t.checked = !t.checked;
      App.error(ex);
    }
  });

  function edit(p) {
    const isNew = !p;
    p = p || { trackStock: true, active: true, tax: 0, unit: 'piece', category: F.cat || (App.list('categories')[0] || {}).name || '' };
    const cats = App.list('categories');
    const units = App.list('units');
    const taxes = [0, 5, 12, 18, 28];
    const m = App.modal({
      title: isNew ? 'Add product' : 'Edit product',
      drawer: true,
      size: 'lg',
      body: `<form id="pf" class="stack" autocomplete="off">
        <div class="field"><label>Name</label><input class="input" name="name" value="${esc(p.name || '')}" required placeholder="e.g. Cappuccino"></div>
        <div class="form-grid">
          <div class="field"><label>Category</label><select class="select" name="category">${cats.map((c) => `<option value="${esc(c.name)}" ${c.name === p.category ? 'selected' : ''}>${esc(c.label || c.name)}</option>`).join('')}${
            p.category && !cats.find((c) => c.name === p.category) ? `<option value="${esc(p.category)}" selected>${esc(p.category)}</option>` : ''
          }</select>${App.can('admin') ? '<span class="hint"><a href="settings.html#lists">Manage categories</a></span>' : ''}</div>
          <div class="field"><label>Unit</label><select class="select" name="unit">${units.map((u) => `<option value="${esc(u.name)}" ${u.name === p.unit ? 'selected' : ''}>${esc(u.label || u.name)}</option>`).join('')}</select></div>
          <div class="field"><label>Selling price</label><div class="input-wrap"><input class="input num" name="price" data-type="number" type="number" step="0.01" min="0" value="${p.price ?? ''}" required placeholder="0.00"><span class="input-suffix">${esc(App.currencySymbol())}</span></div></div>
          <div class="field"><label>Cost price <span class="muted">(optional)</span></label><input class="input num" name="cost" data-type="number" type="number" step="0.01" min="0" value="${p.cost || ''}" placeholder="0.00"><span class="hint" id="marginHint"></span></div>
          <div class="field span-2"><label>Tax rate (${esc(App.session.settings.taxLabel || 'Tax')})</label>
            <div class="row" style="flex-wrap:wrap"><div class="segmented" id="taxPick">${taxes.map((t) => `<button type="button" data-t="${t}">${t}%</button>`).join('')}</div>
            <div class="input-wrap" style="width:120px"><input class="input num" name="tax" data-type="number" type="number" step="0.01" min="0" max="100" value="${p.tax}"><span class="input-suffix">%</span></div></div></div>
          <div class="field"><label>SKU / code</label><input class="input mono" name="sku" value="${esc(p.sku || '')}" placeholder="Auto-generated if empty"></div>
          <div class="field"><label>Barcode</label><input class="input mono" name="barcode" value="${esc(p.barcode || '')}" placeholder="Scan or type"></div>
        </div>
        <div class="card card-pad stack" style="background:var(--surface-2)">
          <label class="switch"><input type="checkbox" name="trackStock" ${p.trackStock ? 'checked' : ''}><span class="track"></span><span class="switch-text"><b>Track stock</b><small>Turn off for made-to-order items and services.</small></span></label>
          <div class="form-grid" id="stockFields">
            ${isNew ? `<div class="field"><label>Opening stock</label><input class="input num" name="stock" data-type="number" type="number" step="any" value="0"></div>` : `<div class="field"><label>In stock</label><div class="row"><b class="num" style="font-size:18px">${App.qty(p.stock)}</b><span class="muted">${esc(p.unit)}</span><a class="btn btn-sm" href="inventory.html?adjust=${p.id}">Adjust stock</a></div></div>`}
            <div class="field"><label>Low-stock alert at</label><input class="input num" name="minStock" data-type="number" type="number" step="any" min="0" value="${p.minStock || 0}"></div>
          </div>
        </div>
        <div class="field"><label>Description <span class="muted">(optional)</span></label><textarea class="textarea" name="description" rows="2">${esc(p.description || '')}</textarea></div>
        <label class="switch"><input type="checkbox" name="active" ${p.active ? 'checked' : ''}><span class="track"></span><span class="switch-text"><b>Show on billing screen</b><small>Hidden products keep their history but can't be sold.</small></span></label>
        <div class="form-error hidden"></div>
      </form>`,
      footer: `${isNew ? '' : `<button class="btn btn-danger-ghost" data-del>${icon('trash', 'icon-sm')}Delete</button>`}<span class="spacer"></span><button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="pf">${isNew ? 'Add product' : 'Save changes'}</button>`,
    });
    const f = m.$('#pf');
    const syncTax = () => m.$$('#taxPick button').forEach((b) => b.classList.toggle('active', Number(b.dataset.t) === Number(f.tax.value)));
    const syncMargin = () => {
      const pr = Number(f.price.value);
      const c = Number(f.cost.value);
      m.$('#marginHint').textContent = pr > 0 && c > 0 ? `Margin ${Math.round(((pr - c) / pr) * 100)}% · profit ${money(pr - c)} per ${f.unit.value}` : '';
    };
    const syncStock = () => (m.$('#stockFields').style.display = f.trackStock.checked ? '' : 'none');
    m.$('#taxPick').addEventListener('click', (e) => {
      const b = e.target.closest('[data-t]');
      if (b) {
        f.tax.value = b.dataset.t;
        syncTax();
      }
    });
    f.tax.addEventListener('input', syncTax);
    f.price.addEventListener('input', syncMargin);
    f.cost.addEventListener('input', syncMargin);
    f.trackStock.addEventListener('change', syncStock);
    syncTax();
    syncMargin();
    syncStock();

    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = m.$('.form-error');
      const data = App.formData(f);
      if (!data.name) {
        err.textContent = 'Enter a product name.';
        return err.classList.remove('hidden');
      }
      try {
        const saved = await App.busy(m.$('[type=submit]'), () =>
          isNew ? App.api('products', { method: 'POST', body: data }) : App.api('products', { method: 'PUT', query: { id: p.id }, body: data })
        );
        if (isNew) products.unshift(saved);
        else products[products.findIndex((x) => x.id === saved.id)] = saved;
        products.sort((a, b) => a.name.localeCompare(b.name));
        render();
        m.close();
        App.toast(isNew ? `${saved.name} added` : 'Product saved');
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('hidden');
      }
    });
    m.$('[data-del]')?.addEventListener('click', async () => {
      if (!(await App.confirm({ title: `Delete ${esc(p.name)}?`, message: 'Past sales keep the item name, but the product is removed from your catalogue. To stop selling it temporarily, hide it instead.', confirmText: 'Delete product', danger: true }))) return;
      try {
        await App.api('products', { method: 'DELETE', query: { id: p.id } });
        products = products.filter((x) => x.id !== p.id);
        render();
        m.close();
        App.toast('Product deleted');
      } catch (ex) {
        App.error(ex);
      }
    });
  }

  // ------------------------------------------------------------ CSV
  const COLS = ['name', 'sku', 'barcode', 'category', 'price', 'cost', 'tax', 'unit', 'stock', 'minStock', 'trackStock'];
  App.$('#export').addEventListener('click', () =>
    App.downloadCSV('products.csv', [COLS, ...products.map((p) => [p.name, p.sku, p.barcode, App.categoryLabel(p.category), p.price, p.cost, p.tax, p.unit, p.stock, p.minStock, p.trackStock ? 'yes' : 'no'])])
  );
  App.$('#import').addEventListener('click', () => {
    const m = App.modal({
      title: 'Import products',
      subtitle: 'Upload a CSV file. Existing SKUs are updated; new ones are added.',
      body: `<div class="stack">
        <p class="small muted">Columns (header row required): <span class="mono">${COLS.join(', ')}</span>. Only <b>name</b> and <b>price</b> are required. Category can be the name shown in your list.</p>
        <div class="row"><button class="btn btn-sm" data-template>${icon('download', 'icon-sm')}Download template</button></div>
        <input type="file" accept=".csv,text/csv" class="input" style="padding:8px">
        <div id="impResult"></div></div>`,
      footer: `<button class="btn" data-close>Close</button><button class="btn btn-primary" data-go disabled>Import</button>`,
    });
    let rows = [];
    m.$('[data-template]').addEventListener('click', () =>
      App.downloadCSV('products_template.csv', [COLS, ['Masala Chai', 'TEA-01', '', 'Tea', '80', '15', '5', 'piece', '0', '0', 'no'], ['Ceramic Mug', 'MER-02', '8906012340028', 'Merchandise', '450', '180', '18', 'piece', '24', '5', 'yes']])
    );
    m.$('input[type=file]').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const parsed = App.parseCSV(await file.text());
      const header = (parsed.shift() || []).map((h) => h.trim().toLowerCase().replace(/[^a-z]/g, ''));
      const idx = Object.fromEntries(COLS.map((c) => [c, header.indexOf(c.toLowerCase())]));
      if (idx.name < 0 || idx.price < 0) {
        m.$('#impResult').innerHTML = '<div class="form-error">The file needs at least “name” and “price” columns.</div>';
        return;
      }
      rows = parsed.map((r) => Object.fromEntries(COLS.map((c) => [c, idx[c] >= 0 ? (r[idx[c]] || '').trim() : ''])));
      m.$('#impResult').innerHTML = `<p><b>${rows.length}</b> products ready to import.</p>`;
      m.$('[data-go]').disabled = !rows.length;
    });
    m.$('[data-go]').addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      btn.disabled = true;
      const cats = App.list('categories');
      let added = 0,
        updated = 0;
      const errors = [];
      for (const [i, r] of rows.entries()) {
        btn.textContent = `Importing ${i + 1}/${rows.length}…`;
        const catMatch = cats.find((c) => c.name.toLowerCase() === r.category.toLowerCase() || (c.label || '').toLowerCase() === r.category.toLowerCase());
        const body = {
          name: r.name,
          sku: r.sku,
          barcode: r.barcode,
          category: catMatch ? catMatch.name : r.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''),
          price: Number(r.price) || 0,
          cost: Number(r.cost) || 0,
          tax: Number(r.tax) || 0,
          unit: r.unit || 'piece',
          minStock: Number(r.minStock) || 0,
          trackStock: !/^(no|false|0)$/i.test(r.trackStock || 'yes'),
        };
        try {
          if (!r.name) throw new Error('missing name');
          const existing = r.sku && products.find((p) => p.sku.toLowerCase() === r.sku.toLowerCase());
          if (existing) {
            await App.api('products', { method: 'PUT', query: { id: existing.id }, body });
            updated++;
          } else {
            await App.api('products', { method: 'POST', body: { ...body, stock: Number(r.stock) || 0 } });
            added++;
          }
        } catch (ex) {
          errors.push(`Row ${i + 2}${r.name ? ' (' + r.name + ')' : ''}: ${ex.message}`);
        }
      }
      m.$('#impResult').innerHTML = `<p><b>${added}</b> added, <b>${updated}</b> updated${errors.length ? `, <b>${errors.length}</b> skipped` : ''}.</p>${
        errors.length ? `<div class="form-error" style="max-height:140px;overflow:auto">${errors.map(esc).join('<br>')}</div>` : ''
      }`;
      btn.textContent = 'Done';
      load();
    });
  });

  App.$('#q').addEventListener('input', (e) => {
    F.q = e.target.value.trim();
    render();
  });
  App.$('#cat').addEventListener('change', (e) => {
    F.cat = e.target.value;
    render();
  });
  App.$('#status').addEventListener('change', (e) => {
    F.status = e.target.value;
    render();
  });
  App.$('#add').addEventListener('click', () => edit());
  App.onKey((e) => {
    if (e.key === 'n' && !App.isTyping(e)) {
      e.preventDefault();
      edit();
      return true;
    }
  });

  renderCatFilter();
  App.$('#rows').innerHTML = `<tr><td colspan="7"><div class="skeleton" style="height:240px"></div></td></tr>`;
  await load();
  void price;
})();
