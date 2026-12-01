/* simplepos — sign in */
(async function () {
  'use strict';
  const { icon, esc } = App;
  const params = new URLSearchParams(location.search);
  const next = params.get('next');
  // Demo logins are only offered on a local install (or when explicitly enabled).
  const showDemo = window.SIMPLEPOS_DEMO === true || ['localhost', '127.0.0.1'].includes(location.hostname);

  // Already signed in? Go straight in.
  try {
    const s = await App.api('auth');
    if (s && s.user) {
      location.replace(next && /^[\w-]+\.html$/.test(next) ? next : App.homeFor(s.user.role));
      return;
    }
  } catch (e) {
    /* server down: still show the form, the error will surface on submit */
  }

  document.body.innerHTML = `
    <div class="auth">
      <section class="auth-art">
        <div class="brand" style="padding:0"><div class="brand-mark">s</div><div class="brand-text"><div class="brand-name">simplepos</div><div class="brand-sub">Point of sale for shops, cafés & restaurants</div></div></div>
        <div>
          <h2>Bill faster.<br>Know your numbers.</h2>
          <p class="lead">Barcode-ready billing, table tabs, split payments, stock that keeps itself up to date, and reports you can act on.</p>
        </div>
        <div class="auth-points">
          <span>${icon('scan')}Scan & bill</span>
          <span>${icon('table')}Tables & tabs</span>
          <span>${icon('boxes')}Live stock</span>
          <span>${icon('chart')}Daily reports</span>
        </div>
        <div class="receipt-art" aria-hidden="true">
          <div class="c" style="font-weight:700;font-size:13px">YOUR STORE</div>
          <div class="c">Invoice #00128 · 12:41</div>
          <div class="rule"></div>
          <div class="rw"><span>2 × Cappuccino</span><span>360.00</span></div>
          <div class="rw"><span>1 × Croissant</span><span>110.00</span></div>
          <div class="rw"><span>1 × Cold Brew</span><span>220.00</span></div>
          <div class="rule"></div>
          <div class="rw"><span>GST 5%</span><span>34.50</span></div>
          <div class="rw" style="font-weight:700;font-size:13px"><span>TOTAL</span><span>724.50</span></div>
          <div class="rw"><span>UPI</span><span>724.50</span></div>
          <div class="rule"></div>
          <div class="c">Thank you, visit again!</div>
        </div>
      </section>
      <section class="auth-form-side">
        <form class="auth-card" id="loginForm" novalidate>
          <div>
            <h1>Welcome back</h1>
            <p class="sub">Sign in to your till.</p>
          </div>
          <div class="stack" style="gap:16px">
            <div class="field"><label for="username">Username</label>
              <div class="input-wrap">${icon('user')}<input class="input" id="username" name="username" autocomplete="username" autocapitalize="none" spellcheck="false" required autofocus></div></div>
            <div class="field"><label for="password">Password</label>
              <div class="input-wrap">${icon('lock')}<input class="input" id="password" name="password" type="password" autocomplete="current-password" required>
              <button type="button" class="btn btn-ghost btn-icon btn-sm pw-toggle" aria-label="Show password">${icon('eye', 'icon-sm')}</button></div></div>
            <div class="form-error hidden" role="alert"></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit">Sign in</button>
          </div>
          <p class="muted small" style="text-align:center">New business? <a href="register.html">Create an account</a></p>
          <div class="demo-logins ${showDemo ? '' : 'hidden'}" id="demo">
            <b>Demo accounts</b> — click to fill:<br>
            <button type="button" data-u="owner" data-p="owner123">owner / owner123</button>
            <button type="button" data-u="manager" data-p="manager123">manager / manager123</button>
            <button type="button" data-u="cashier" data-p="cashier123">cashier / cashier123</button>
          </div>
        </form>
      </section>
    </div>`;

  const form = App.$('#loginForm');
  const err = App.$('.form-error');
  const pw = App.$('#password');
  App.$('.pw-toggle').addEventListener('click', (e) => {
    const show = pw.type === 'password';
    pw.type = show ? 'text' : 'password';
    e.currentTarget.innerHTML = icon(show ? 'eyeOff' : 'eye', 'icon-sm');
  });
  App.$('#demo').addEventListener('click', (e) => {
    const b = e.target.closest('[data-u]');
    if (!b) return;
    form.username.value = b.dataset.u;
    pw.value = b.dataset.p;
    form.requestSubmit();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    err.classList.add('hidden');
    const username = form.username.value.trim();
    if (!username || !pw.value) {
      err.textContent = 'Enter your username and password.';
      err.classList.remove('hidden');
      return;
    }
    try {
      const s = await App.busy(form.querySelector('[type=submit]'), () => App.api('auth', { method: 'POST', body: { action: 'login', username, password: pw.value } }));
      Object.keys(localStorage).filter((k) => k.startsWith('sp.cart.')).forEach((k) => localStorage.removeItem(k));
      location.replace(next && /^[\w-]+\.html$/.test(next) ? next : App.homeFor(s.user.role));
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
      pw.select();
    }
  });
  void esc;
})();
