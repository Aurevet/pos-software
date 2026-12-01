/* simplepos — operator admin panel (the SaaS owner's console).
   Uses admin-auth.php / admin-tenants.php, which run under a separate
   session cookie from tenant logins (see server/php/lib/AdminAuth.php). */
(async function () {
  'use strict';
  const { esc, icon } = App;
  const page = document.body.dataset.adminPage;

  let status = { admin: null, needsSetup: false };
  try {
    status = await App.api('admin-auth');
  } catch (e) {
    /* show the form; submitting will report the problem */
  }

  // ------------------------------------------------------------ sign in / first-time setup
  if (page === 'login') {
    if (status.admin) return location.replace('index.html');
    const setup = status.needsSetup;
    document.body.innerHTML = `
      <div class="auth" style="grid-template-columns:1fr">
        <section class="auth-form-side" style="background:var(--bg)">
          <form class="auth-card card card-pad" id="f" style="padding:32px">
            <div class="brand" style="padding:0"><div class="brand-mark">s</div><div class="brand-text"><div class="brand-name" style="color:var(--ink)">simplepos</div><div class="brand-sub">Operator console</div></div></div>
            <div><h1>${setup ? 'Create the operator account' : 'Operator sign in'}</h1>
              <p class="sub">${setup ? 'This runs once. After the first operator exists, this form is disabled.' : 'Manage every business using this installation.'}</p></div>
            <div class="stack" style="gap:14px">
              ${setup ? '<div class="field"><label>Your name</label><input class="input" name="displayName" autocomplete="name"></div>' : ''}
              <div class="field"><label>Username</label><input class="input" name="username" autocomplete="username" required autofocus></div>
              <div class="field"><label>Password</label><input class="input" name="password" type="password" autocomplete="${setup ? 'new-password' : 'current-password'}" required></div>
              ${setup ? '<div class="field"><label>Confirm password</label><input class="input" name="confirm" type="password" autocomplete="new-password" required></div>' : ''}
              <div class="form-error hidden"></div>
              <button class="btn btn-primary btn-lg btn-block" type="submit">${setup ? 'Create operator account' : 'Sign in'}</button>
            </div>
            <p class="muted small">This console is separate from shop logins. Shop staff sign in at <a href="../login.html">the POS</a>.</p>
          </form>
        </section>
      </div>`;
    const f = App.$('#f');
    const err = App.$('.form-error');
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const d = App.formData(f);
      const problem = setup && d.password.length < 8 ? 'Password must be at least 8 characters.' : setup && d.password !== d.confirm ? 'Passwords do not match.' : '';
      if (problem) {
        err.textContent = problem;
        return err.classList.remove('hidden');
      }
      try {
        await App.busy(f.querySelector('[type=submit]'), () => App.api('admin-auth', { method: 'POST', body: { action: setup ? 'setup' : 'login', ...d } }));
        location.replace('index.html');
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('hidden');
      }
    });
    return;
  }

  // ------------------------------------------------------------ tenant console
  if (!status.admin) return location.replace('login.html');
  document.body.innerHTML = `
    <div class="app" style="grid-template-columns:1fr">
      <div class="main">
        <header class="topbar">
          <div class="brand" style="padding:0;min-height:0"><div class="brand-mark" style="width:32px;height:32px;font-size:15px">s</div><div class="brand-text"><div class="brand-name" style="color:var(--ink)">simplepos</div><div class="brand-sub">Operator console</div></div></div>
          <span class="spacer"></span>
          <button class="btn btn-ghost btn-icon btn-sm" id="theme" title="Toggle dark mode">${icon('moon', 'icon-sm')}</button>
          <span class="badge">${esc(status.admin.name || status.admin.username)}</span>
          <button class="btn btn-sm" id="logout">${icon('logout', 'icon-sm')}Sign out</button>
        </header>
        <div class="content" style="margin:0 auto">
          <div class="page-head"><div><h1>Businesses</h1><p>Every tenant on this installation, with their staff logins.</p></div>
            <button class="btn btn-primary" id="add">${icon('plus', 'icon-sm')}New business</button></div>
          <div class="grid grid-4" id="stats"></div>
          <div class="card">
            <div class="toolbar"><div class="input-wrap">${icon('search')}<input class="input" id="q" type="search" placeholder="Search businesses or usernames"></div></div>
            <div class="table-wrap"><table class="table"><thead><tr><th>Business</th><th>Region</th><th>Logins</th><th>Status</th><th>Created</th><th></th></tr></thead><tbody id="rows"></tbody></table></div>
          </div>
        </div>
      </div>
    </div>`;

  let tenants = [];
  let query = '';
  const load = async () => {
    try {
      tenants = await App.api('admin-tenants');
      render();
    } catch (e) {
      App.error(e);
    }
  };
  function render() {
    const active = tenants.filter((t) => t.status === 'active').length;
    App.$('#stats').innerHTML = [
      ['Businesses', tenants.length, 'store'],
      ['Active', active, 'check'],
      ['Suspended', tenants.length - active, 'pause'],
      ['Staff logins', tenants.reduce((n, t) => n + t.users.length, 0), 'users'],
    ]
      .map(([l, v, i]) => `<div class="card stat"><div class="stat-label">${icon(i, 'icon-sm')}${l}</div><div class="stat-value">${v}</div></div>`)
      .join('');
    const q = query.toLowerCase();
    const list = tenants.filter((t) => !q || t.name.toLowerCase().includes(q) || t.users.some((u) => u.username.toLowerCase().includes(q)));
    App.$('#rows').innerHTML = list.length
      ? list
          .map(
            (t) => `<tr>
        <td><div class="cell-main"><span class="monogram">${esc(App.initials(t.name))}</span><div><b>${esc(t.name)}</b><small>#${t.id} · ${esc(t.currency)} · ${esc(t.timezone)}</small></div></div></td>
        <td>${esc(t.region || '—')}</td>
        <td class="small">${t.users.map((u) => `<span class="mono">${esc(u.username)}</span> <span class="muted">(${esc(u.role)}${u.active ? '' : ', disabled'})</span>`).join('<br>') || '—'}</td>
        <td>${t.status === 'active' ? '<span class="badge badge-success"><span class="dot"></span>Active</span>' : '<span class="badge badge-danger"><span class="dot"></span>Suspended</span>'}</td>
        <td>${App.date(t.createdAt)}</td>
        <td class="r"><button class="btn btn-sm ${t.status === 'active' ? 'btn-danger-ghost' : ''}" data-toggle="${t.id}">${t.status === 'active' ? 'Suspend' : 'Reactivate'}</button></td></tr>`
          )
          .join('')
      : `<tr><td colspan="6"><div class="empty">${icon('store')}<h3>No businesses yet</h3><p>Create one, or let shops sign up from the POS register page.</p></div></td></tr>`;
  }

  App.$('#rows').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-toggle]');
    if (!b) return;
    const t = tenants.find((x) => x.id === b.dataset.toggle);
    const suspend = t.status === 'active';
    if (suspend && !(await App.confirm({ title: `Suspend ${esc(t.name)}?`, message: 'Their staff can no longer sign in. Data is kept and you can reactivate any time.', confirmText: 'Suspend', danger: true }))) return;
    try {
      await App.api('admin-tenants', { method: 'PUT', query: { id: t.id }, body: { status: suspend ? 'suspended' : 'active' } });
      App.toast(`${t.name} ${suspend ? 'suspended' : 'reactivated'}`);
      load();
    } catch (ex) {
      App.error(ex);
    }
  });
  App.$('#q').addEventListener('input', (e) => {
    query = e.target.value.trim();
    render();
  });
  App.$('#theme').addEventListener('click', () => App.toggleTheme());
  App.$('#logout').addEventListener('click', async () => {
    try {
      await App.api('admin-auth', { method: 'POST', body: { action: 'logout' } });
    } catch (e) {}
    location.replace('login.html');
  });
  App.$('#add').addEventListener('click', () => {
    let zones = ['UTC'];
    try {
      zones = Intl.supportedValuesOf('timeZone');
    } catch (e) {}
    const m = App.modal({
      title: 'New business',
      subtitle: 'Creates the business with starter settings and its owner login.',
      body: `<form id="tf" class="stack" autocomplete="off">
        <div class="form-grid">
          <div class="field span-2"><label>Business name</label><input class="input" name="name" required></div>
          <div class="field"><label>Currency</label><input class="input mono" name="currency" value="INR" maxlength="3"></div>
          <div class="field"><label>Time zone</label><select class="select" name="timezone">${zones.map((z) => `<option ${z === 'Asia/Kolkata' ? 'selected' : ''}>${z}</option>`).join('')}</select></div>
          <div class="field"><label>Region</label><input class="input" name="region" placeholder="e.g. IN, US"></div>
          <div class="field"><label>Owner's name</label><input class="input" name="displayName"></div>
          <div class="field"><label>Owner username</label><input class="input mono" name="username" required></div>
          <div class="field"><label>Owner password</label><input class="input" name="password" type="password" minlength="8" required autocomplete="new-password"></div>
        </div><div class="form-error hidden"></div></form>`,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" type="submit" form="tf">Create business</button>',
    });
    m.$('#tf').addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const d = App.formData(e.target);
        await App.busy(m.$('[type=submit]'), () => App.api('admin-tenants', { method: 'POST', body: d }));
        m.close();
        App.toast(`${d.name} created — share the login securely`);
        load();
      } catch (ex) {
        const err = m.$('.form-error');
        err.textContent = ex.message;
        err.classList.remove('hidden');
      }
    });
  });
  load();
})();
