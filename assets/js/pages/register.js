/* simplepos — create a business account */
(function () {
  'use strict';
  const { icon, esc } = App;
  const CURRENCIES = [
    ['INR', 'Indian Rupee (₹)'], ['USD', 'US Dollar ($)'], ['EUR', 'Euro (€)'], ['GBP', 'British Pound (£)'], ['AED', 'UAE Dirham'],
    ['SGD', 'Singapore Dollar'], ['AUD', 'Australian Dollar'], ['CAD', 'Canadian Dollar'], ['LKR', 'Sri Lankan Rupee'], ['NPR', 'Nepalese Rupee'],
  ];
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const guessCurrency = tz === 'Asia/Kolkata' || tz === 'Asia/Calcutta' ? 'INR' : tz.startsWith('Europe/London') ? 'GBP' : tz.startsWith('Europe/') ? 'EUR' : tz === 'Asia/Dubai' ? 'AED' : 'USD';

  document.body.innerHTML = `
    <div class="auth">
      <section class="auth-art">
        <div class="brand" style="padding:0"><div class="brand-mark">s</div><div class="brand-text"><div class="brand-name">simplepos</div><div class="brand-sub">Set up in two minutes</div></div></div>
        <div>
          <h2>Your counter,<br>ready by lunch.</h2>
          <p class="lead">Create your business, add products, and take your first payment today. Invite cashiers and managers whenever you're ready.</p>
        </div>
        <div class="auth-points"><span>${icon('check')}No card needed</span><span>${icon('check')}Unlimited bills</span><span>${icon('check')}Staff roles</span></div>
      </section>
      <section class="auth-form-side">
        <form class="auth-card" id="regForm" novalidate>
          <div><h1>Create your account</h1><p class="sub">You'll be the owner (admin) of this business.</p></div>
          <div class="stack" style="gap:14px">
            <div class="field"><label>Business name</label><input class="input" name="businessName" placeholder="e.g. Sunrise Café" required autofocus></div>
            <div class="form-grid">
              <div class="field"><label>Your name</label><input class="input" name="displayName" placeholder="Jane Doe" autocomplete="name"></div>
              <div class="field"><label>Currency</label><select class="select" name="currency">${CURRENCIES.map(([c, l]) => `<option value="${c}" ${c === guessCurrency ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
            </div>
            <div class="field"><label>Username</label><input class="input" name="username" autocomplete="username" autocapitalize="none" placeholder="sunrise_owner" required><span class="hint">Letters, numbers and . _ - @ + — an email works too.</span></div>
            <div class="form-grid">
              <div class="field"><label>Password</label><input class="input" name="password" type="password" autocomplete="new-password" minlength="8" required></div>
              <div class="field"><label>Confirm password</label><input class="input" name="confirm" type="password" autocomplete="new-password" required></div>
            </div>
            <div class="form-error hidden" role="alert"></div>
            <button class="btn btn-primary btn-lg btn-block" type="submit">Create business</button>
          </div>
          <p class="muted small" style="text-align:center">Already have an account? <a href="login.html">Sign in</a></p>
        </form>
      </section>
    </div>`;

  const form = App.$('#regForm');
  const err = App.$('.form-error');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const d = App.formData(form);
    const problem = !d.businessName
      ? 'Enter your business name.'
      : !/^[A-Za-z0-9._@+-]{3,64}$/.test(d.username)
      ? 'Username must be 3–64 characters: letters, numbers and . _ - @ + (no spaces).'
      : form.password.value.length < 8
      ? 'Password must be at least 8 characters.'
      : form.password.value !== form.confirm.value
      ? 'Passwords do not match.'
      : '';
    if (problem) {
      err.textContent = problem;
      err.classList.remove('hidden');
      return;
    }
    err.classList.add('hidden');
    try {
      await App.busy(form.querySelector('[type=submit]'), () =>
        App.api('auth', { method: 'POST', body: { action: 'register', ...d, password: form.password.value, timezone: tz } })
      );
      location.replace('settings.html?welcome=1');
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
    }
  });
})();
