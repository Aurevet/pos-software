/* simplepos — dashboard */
(async function () {
  'use strict';
  const { esc, money, icon } = App;
  const session = await App.boot({ title: 'Dashboard', role: 'manager' });

  const view = App.$('#view');
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const first = (session.user.name || '').split(' ')[0];
  view.innerHTML = `
    <div class="page-head">
      <div><h1>${greet}${first ? ', ' + esc(first) : ''}</h1><p>${App.date(App.today(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · here's how today is going.</p></div>
      <div class="row"><a class="btn" href="reports.html">${icon('chart', 'icon-sm')}Full reports</a><a class="btn btn-primary" href="pos-billing.html">${icon('plus', 'icon-sm')}New sale</a></div>
    </div>
    <div class="grid grid-4" id="kpis">${'<div class="card stat"><div class="skeleton" style="height:76px"></div></div>'.repeat(4)}</div>
    <div class="grid grid-main">
      <div class="card"><div class="card-head"><div><h2>Revenue, last 14 days</h2><p id="trendSub">Paid bills per day</p></div></div><div class="card-body"><div id="trend" style="height:240px"></div></div></div>
      <div class="card"><div class="card-head"><div><h2>Payments today</h2><p>By method</p></div></div><div class="card-body" id="payMix"></div></div>
    </div>
    <div class="grid grid-3">
      <div class="card"><div class="card-head"><div><h2>Busy hours</h2><p>Bills per hour today</p></div></div><div class="card-body"><div id="hours" style="height:180px"></div></div></div>
      <div class="card"><div class="card-head"><div><h2>Top sellers today</h2><p>By revenue</p></div></div><div class="card-body" id="top"></div></div>
      <div class="card"><div class="card-head"><div><h2>Low stock</h2><p>At or below alert level</p></div><a class="btn btn-sm btn-ghost" href="inventory.html?f=low">View all</a></div><div id="low"></div></div>
    </div>
    <div class="card"><div class="card-head"><div><h2>Latest bills</h2></div><a class="btn btn-sm btn-ghost" href="sales.html">All sales</a></div><div class="table-wrap" id="recent"></div></div>`;

  const today = App.today();
  let data;
  try {
    const [t, y, trend, recent, orders] = await Promise.all([
      App.api('reports', { query: { from: today, to: today, lowStock: 1 } }),
      App.api('reports', { query: { from: App.addDays(today, -1), to: App.addDays(today, -1) } }),
      App.api('reports', { query: { from: App.addDays(today, -13), to: today } }),
      App.api('sales', { query: { limit: 6 } }),
      App.api('orders'),
    ]);
    data = { t, y, trend, recent, orders };
  } catch (e) {
    App.error(e);
    return;
  }

  const delta = (now, before) => {
    if (!before) return now ? '<span class="delta up">New</span>' : '<span class="delta flat">—</span>';
    const pct = Math.round(((now - before) / before) * 100);
    return `<span class="delta ${pct > 0 ? 'up' : pct < 0 ? 'down' : 'flat'}">${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${Math.abs(pct)}%</span>`;
  };
  function renderKpis() {
    const t = data.t.totals;
    const y = data.y.totals;
    const tables = data.orders.filter((o) => o.key.startsWith('table:')).length;
    App.$('#kpis').innerHTML = `
      <div class="card stat"><div class="stat-label">${icon('trend', 'icon-sm')}Revenue today</div><div class="stat-value">${money(t.revenue)}</div><div class="stat-foot">${delta(t.revenue, y.revenue)} vs yesterday (${money(y.revenue)})</div></div>
      <div class="card stat"><div class="stat-label">${icon('receipt', 'icon-sm')}Bills</div><div class="stat-value">${App.number(t.orders)}</div><div class="stat-foot">${delta(t.orders, y.orders)} · ${tables} open table${tables === 1 ? '' : 's'}</div></div>
      <div class="card stat"><div class="stat-label">${icon('tag', 'icon-sm')}Average bill</div><div class="stat-value">${money(t.averageOrder)}</div><div class="stat-foot">${delta(t.averageOrder, y.averageOrder)} vs yesterday</div></div>
      <div class="card stat"><div class="stat-label">${icon('coffee', 'icon-sm')}Gross profit (est.)</div><div class="stat-value">${money(t.profit)}</div><div class="stat-foot">${t.netSales ? Math.round((t.profit / t.netSales) * 100) + '% margin on net sales' : 'Add cost prices to see margin'}</div></div>`;
  }

  function renderCharts() {
    // fill missing days so the axis is continuous
    const byDay = Object.fromEntries(data.trend.byDay.map((d) => [d.day, d]));
    const days = Array.from({ length: 14 }, (_, i) => App.addDays(today, i - 13));
    App.columnChart(
      App.$('#trend'),
      days.map((d) => ({
        label: App.date(d, { day: 'numeric', month: 'short' }),
        tipLabel: App.date(d, { weekday: 'short', day: 'numeric', month: 'short' }),
        value: byDay[d] ? byDay[d].revenue : 0,
        sub: byDay[d] ? `${byDay[d].orders} bills` : 'No sales',
      })),
      { height: 240, highlightLast: true }
    );
    App.$('#trendSub').textContent = `${money(data.trend.totals.revenue)} from ${App.number(data.trend.totals.orders)} bills · today highlighted`;

    const byHour = Object.fromEntries(data.t.byHour.map((h) => [h.hour, h]));
    const hours = data.t.byHour.length ? Array.from({ length: 16 }, (_, i) => i + 7) : [];
    if (hours.length)
      App.columnChart(
        App.$('#hours'),
        hours.map((h) => ({ label: `${h % 12 || 12}${h < 12 ? 'a' : 'p'}`, tipLabel: `${h % 12 || 12}:00 ${h < 12 ? 'am' : 'pm'}`, value: byHour[h] ? byHour[h].orders : 0, sub: byHour[h] ? money(byHour[h].revenue) : '' })),
        { height: 180, format: (v) => `${App.number(v)} bills` }
      );
    else App.$('#hours').innerHTML = `<div class="empty" style="padding:24px">${icon('clock')}<p>No bills yet today.</p></div>`;

    App.segmentChart(App.$('#payMix'), data.t.byPayment.map((p) => ({ label: p.method, value: p.amount })));

    const top = data.t.topProducts.slice(0, 6);
    const max = Math.max(...top.map((p) => p.revenue), 1);
    App.$('#top').innerHTML = top.length
      ? `<div class="hbar-list">${top
          .map((p) => `<div class="hbar"><span class="truncate">${esc(p.name)} <span class="muted">× ${App.qty(p.quantity)}</span></span><span class="val">${money(p.revenue)}</span><div class="track"><div class="fill" style="width:${(p.revenue / max) * 100}%"></div></div></div>`)
          .join('')}</div>`
      : '<p class="muted small">Nothing sold yet today.</p>';

    const low = data.t.lowStock || [];
    App.$('#low').innerHTML = low.length
      ? `<table class="table">${low
          .map(
            (p) => `<tr><td><b>${esc(p.name)}</b><br><small class="muted mono">${esc(p.sku)}</small></td><td class="r"><span class="badge ${p.stock <= 0 ? 'badge-danger' : 'badge-warning'}">${App.qty(p.stock)} ${esc(p.unit)}</span></td></tr>`
          )
          .join('')}</table>`
      : `<div class="empty" style="padding:28px">${icon('check')}<p>All tracked items are above their alert level.</p></div>`;

    const r = data.recent.items;
    App.$('#recent').innerHTML = r.length
      ? `<table class="table"><thead><tr><th>Invoice</th><th>Time</th><th>Customer</th><th>Order</th><th>Payment</th><th class="r">Total</th></tr></thead><tbody>${r
          .map(
            (s) => `<tr class="clickable" onclick="location.href='sales.html?id=${s.id}'"><td><b>${esc(s.invoiceNumber)}</b>${s.status === 'refunded' ? ' <span class="badge badge-danger">Refunded</span>' : ''}</td><td>${App.dateTime(s.createdAt)}</td>
            <td>${s.customerName && s.customerName !== 'Walk-in' ? esc(s.customerName) : '<span class="muted">Walk-in</span>'}</td><td>${esc(App.orderTypeLabel(s.orderType))}${s.tableName ? ' · ' + esc(s.tableName) : ''}</td>
            <td>${esc(s.paymentMethod)}</td><td class="r num strong">${money(s.total)}</td></tr>`
          )
          .join('')}</tbody></table>`
      : `<div class="empty">${icon('receipt')}<h3>No bills yet</h3><p>Your latest sales will appear here.</p></div>`;
  }

  renderKpis();
  renderCharts();
  let rt;
  window.addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(renderCharts, 150);
  });
})();
