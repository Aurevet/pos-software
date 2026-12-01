/* simplepos — reports */
(async function () {
  'use strict';
  const { esc, money, icon } = App;
  await App.boot({ title: 'Reports', role: 'manager' });

  const view = App.$('#view');
  view.innerHTML = `
    <div class="page-head">
      <div><h1>Reports</h1><p id="sub">Sales performance for the selected period.</p></div>
      <div class="row"><button class="btn" id="csv">${icon('download', 'icon-sm')}Export CSV</button><button class="btn btn-primary" id="zprint">${icon('printer', 'icon-sm')}Print day-end report</button></div>
    </div>
    <div id="range"></div>
    <div id="body"></div>`;

  let r = null;
  const range = App.rangePicker(App.$('#range'), { preset: '7d', onChange: load });

  async function load() {
    const { from, to } = range.get();
    App.$('#body').innerHTML = `<div class="grid grid-4">${'<div class="card stat"><div class="skeleton" style="height:76px"></div></div>'.repeat(4)}</div>`;
    try {
      r = await App.api('reports', { query: { from, to } });
      render();
    } catch (e) {
      App.error(e);
    }
  }

  function kpi(label, value, foot = '', ic = '') {
    return `<div class="card stat"><div class="stat-label">${ic ? icon(ic, 'icon-sm') : ''}${label}</div><div class="stat-value">${value}</div>${foot ? `<div class="stat-foot">${foot}</div>` : ''}</div>`;
  }

  function render() {
    const t = r.totals;
    const label = App.rangeLabel(range.get());
    App.$('#sub').textContent = `${label} · ${App.number(t.orders)} bills`;
    const single = r.from === r.to;
    App.$('#body').innerHTML = `
      <div class="stack" style="gap:16px">
        <div class="grid grid-4">
          ${kpi('Revenue', money(t.revenue), `${money(t.netSales)} net of ${esc(App.session.settings.taxLabel || 'tax')}`, 'trend')}
          ${kpi('Bills', App.number(t.orders), `${App.number(t.customers)} known customers`, 'receipt')}
          ${kpi('Average bill', money(t.averageOrder), '', 'tag')}
          ${kpi('Gross profit (est.)', money(t.profit), t.netSales ? `${Math.round((t.profit / t.netSales) * 100)}% margin · cost ${money(t.cost)}` : '', 'coffee')}
        </div>
        <div class="grid grid-4">
          ${kpi('Discounts given', money(t.discount), t.gross ? `${((t.discount / t.gross) * 100).toFixed(1)}% of gross sales` : '', 'percent')}
          ${kpi(esc(App.session.settings.taxLabel || 'Tax') + ' collected', money(t.tax), '', 'layers')}
          ${kpi('Refunds', money(t.refundAmount), `${t.refunds} bill${t.refunds === 1 ? '' : 's'}`, 'undo')}
          ${kpi('Round off', money(t.roundOff), '', 'cash')}
        </div>
        <div class="grid grid-main">
          <div class="card"><div class="card-head"><div><h2>${single ? 'Revenue by hour' : 'Revenue by day'}</h2><p>Paid bills only</p></div></div><div class="card-body"><div id="c1" style="height:240px"></div></div></div>
          <div class="card"><div class="card-head"><div><h2>Payment methods</h2><p>Money kept, after change</p></div></div><div class="card-body" id="c2"></div></div>
        </div>
        <div class="grid grid-3">
          <div class="card"><div class="card-head"><h2>Categories</h2></div><div class="card-body" id="cats"></div></div>
          <div class="card"><div class="card-head"><h2>Order types</h2></div><div class="card-body" id="types"></div></div>
          <div class="card"><div class="card-head"><h2>Staff</h2></div><div id="staff"></div></div>
        </div>
        <div class="grid grid-2">
          <div class="card"><div class="card-head"><h2>Top products</h2></div><div id="topp"></div></div>
          <div class="card"><div class="card-head"><div><h2>${esc(App.session.settings.taxLabel || 'Tax')} summary</h2><p>For filing</p></div></div><div id="tax"></div></div>
        </div>
      </div>`;

    if (single) {
      const byHour = Object.fromEntries(r.byHour.map((h) => [h.hour, h]));
      App.columnChart(
        App.$('#c1'),
        Array.from({ length: 24 }, (_, h) => ({ label: `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`, tipLabel: `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`, value: byHour[h] ? byHour[h].revenue : 0, sub: byHour[h] ? `${byHour[h].orders} bills` : '' })),
        { height: 240 }
      );
    } else {
      const byDay = Object.fromEntries(r.byDay.map((d) => [d.day, d]));
      const days = [];
      for (let d = r.from; d <= r.to && days.length < 400; d = App.addDays(d, 1)) days.push(d);
      App.columnChart(
        App.$('#c1'),
        days.map((d) => ({ label: App.date(d, { day: 'numeric', month: 'short' }), tipLabel: App.date(d, { weekday: 'short', day: 'numeric', month: 'short' }), value: byDay[d] ? byDay[d].revenue : 0, sub: byDay[d] ? `${byDay[d].orders} bills` : 'No sales' })),
        { height: 240 }
      );
    }
    App.segmentChart(App.$('#c2'), r.byPayment.map((p) => ({ label: p.method, value: p.amount })));

    const hbars = (rows, labelFn, valueKey = 'revenue', subFn = () => '') => {
      const max = Math.max(...rows.map((x) => x[valueKey]), 1);
      return rows.length
        ? `<div class="hbar-list">${rows
            .map((x) => `<div class="hbar"><span class="truncate">${labelFn(x)} <span class="muted">${subFn(x)}</span></span><span class="val">${money(x[valueKey])}</span><div class="track"><div class="fill" style="width:${(x[valueKey] / max) * 100}%"></div></div></div>`)
            .join('')}</div>`
        : '<p class="muted small">No data for this period.</p>';
    };
    App.$('#cats').innerHTML = hbars(r.byCategory, (x) => esc(App.categoryLabel(x.category)), 'revenue', (x) => `× ${App.qty(x.quantity)}`);
    App.$('#types').innerHTML = hbars(r.byOrderType, (x) => esc(App.orderTypeLabel(x.orderType)), 'revenue', (x) => `${x.orders} bills`);
    App.$('#staff').innerHTML = r.byCashier.length
      ? `<table class="table"><thead><tr><th>Cashier</th><th class="r">Bills</th><th class="r">Revenue</th></tr></thead><tbody>${r.byCashier
          .map((c) => `<tr><td>${esc(c.cashier || '—')}</td><td class="r num">${c.orders}</td><td class="r num strong">${money(c.revenue)}</td></tr>`)
          .join('')}</tbody></table>`
      : '<div class="card-body muted small">No data.</div>';
    App.$('#topp').innerHTML = r.topProducts.length
      ? `<table class="table"><thead><tr><th>#</th><th>Product</th><th class="r">Qty</th><th class="r">Revenue</th></tr></thead><tbody>${r.topProducts
          .map((p, i) => `<tr><td class="muted">${i + 1}</td><td><b>${esc(p.name)}</b><br><small class="muted mono">${esc(p.sku)}</small></td><td class="r num">${App.qty(p.quantity)}</td><td class="r num strong">${money(p.revenue)}</td></tr>`)
          .join('')}</tbody></table>`
      : '<div class="card-body muted small">No sales in this period.</div>';
    App.$('#tax').innerHTML = r.taxByRate.length
      ? `<table class="table"><thead><tr><th>Rate</th><th class="r">Taxable value</th><th class="r">Tax</th></tr></thead><tbody>${r.taxByRate
          .map((x) => `<tr><td>${App.number(x.rate)}%</td><td class="r num">${money(x.taxable)}</td><td class="r num strong">${money(x.tax)}</td></tr>`)
          .join('')}<tr><td><b>Total</b></td><td class="r num"><b>${money(r.taxByRate.reduce((s, x) => s + x.taxable, 0))}</b></td><td class="r num"><b>${money(r.taxByRate.reduce((s, x) => s + x.tax, 0))}</b></td></tr></tbody></table>`
      : '<div class="card-body muted small">No taxed sales.</div>';
  }

  App.$('#zprint').addEventListener('click', () => {
    if (!r) return;
    const s = App.session.settings;
    const t = r.totals;
    const rw = (a, b) => `<div class="rw"><span>${a}</span><span>${b}</span></div>`;
    App.printHTML(
      `<div class="c b big">${esc(s.businessName)}</div><div class="c">DAY-END REPORT</div>
       <div class="c">${esc(r.from === r.to ? App.date(r.from) : App.date(r.from) + ' – ' + App.date(r.to))}</div>
       <div class="c">Printed ${esc(App.dateTime(new Date()))} by ${esc(App.session.user.name)}</div><div class="rule"></div>
       ${rw('Bills', t.orders)}${rw('Gross sales', money(t.gross))}${rw('Discounts', '−' + money(t.discount))}${rw(esc(s.taxLabel || 'Tax'), money(t.tax))}${rw('Round off', money(t.roundOff))}
       <div class="rule"></div>${rw('<b>NET REVENUE</b>', '<b>' + money(t.revenue) + '</b>')}${rw('Refunds (' + t.refunds + ')', money(t.refundAmount))}
       <div class="rule"></div><div class="b">PAYMENTS</div>${r.byPayment.map((p) => rw(esc(p.method) + ' (' + p.orders + ')', money(p.amount))).join('') || rw('—', '')}
       <div class="rule"></div><div class="b">ORDER TYPES</div>${r.byOrderType.map((o) => rw(esc(App.orderTypeLabel(o.orderType)) + ' (' + o.orders + ')', money(o.revenue))).join('')}
       <div class="rule"></div><div class="b">${esc(s.taxLabel || 'TAX')} BY RATE</div>${r.taxByRate.map((x) => rw(App.number(x.rate) + '% on ' + money(x.taxable), money(x.tax))).join('') || rw('—', '')}
       <div class="rule"></div><div class="b">STAFF</div>${r.byCashier.map((c) => rw(esc(c.cashier) + ' (' + c.orders + ')', money(c.revenue))).join('')}
       <div class="rule"></div><div class="c">— end of report —</div>`,
      { width: s.receiptWidth || '80', title: 'Day-end report' }
    );
  });

  App.$('#csv').addEventListener('click', () => {
    if (!r) return;
    const rows = [['Section', 'Name', 'Count/Qty', 'Amount']];
    const t = r.totals;
    [['Revenue', t.revenue], ['Bills', t.orders], ['Average bill', t.averageOrder], ['Discounts', t.discount], ['Tax', t.tax], ['Refunds', t.refundAmount], ['Estimated profit', t.profit]].forEach(([k, v]) => rows.push(['Summary', k, '', v]));
    r.byDay.forEach((d) => rows.push(['Day', d.day, d.orders, d.revenue]));
    r.byPayment.forEach((p) => rows.push(['Payment', p.method, p.orders, p.amount]));
    r.byCategory.forEach((c) => rows.push(['Category', App.categoryLabel(c.category), c.quantity, c.revenue]));
    r.topProducts.forEach((p) => rows.push(['Product', p.name, p.quantity, p.revenue]));
    r.taxByRate.forEach((x) => rows.push(['Tax', x.rate + '%', x.taxable, x.tax]));
    r.byCashier.forEach((c) => rows.push(['Staff', c.cashier, c.orders, c.revenue]));
    App.downloadCSV(`report_${r.from}_to_${r.to}.csv`, rows);
  });

  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => r && render(), 150);
  });
  load();
})();
