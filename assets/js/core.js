/* ==========================================================================
   simplepos — shared core
   API client, session boot + app shell, formatting, UI primitives (modal,
   drawer, toast, menu, command palette), receipt printing, charts, and the
   bill calculator (mirrors api/_backend/bill.js).
   ========================================================================== */
(function () {
  'use strict';

  const scriptSrc = document.currentScript && document.currentScript.src;
  const ROOT = scriptSrc ? new URL('../../', scriptSrc).href : location.origin + '/';
  const API_BASE = (window.SIMPLEPOS_API_BASE || new URL('api/', ROOT).href).replace(/\/?$/, '/');
  const ROLE_RANK = { cashier: 1, manager: 2, admin: 3 };

  const App = (window.App = {
    ROOT,
    API_BASE,
    session: null,
    keyHandlers: [],
  });

  // ---------------------------------------------------------------- icons
  const ICONS = {
    dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
    pos: '<path d="M4 4h16v10H4z"/><path d="M8 18h8M12 14v4"/><path d="M8 8h3M8 11h5"/>',
    receipt: '<path d="M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    userPlus: '<circle cx="10" cy="8" r="4"/><path d="M2 21a8 8 0 0 1 13.5-5.8"/><path d="M19 14v6M16 17h6"/>',
    box: '<path d="M21 8 12 3 3 8v8l9 5 9-5z"/><path d="m3 8 9 5 9-5M12 13v8"/>',
    boxes: '<path d="M3 13h8v8H3zM13 13h8v8h-8zM8 3h8v8H8z"/>',
    chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    check: '<path d="M20 6 9 17l-5-5"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 14h12v8H6z"/>',
    table: '<path d="M3 8h18M5 8v12M19 8v12M8 4h8l2 4H6z"/>',
    tag: '<path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    note: '<path d="M15.5 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5z"/><path d="M15 3v6h6M7 13h7M7 17h4"/>',
    pause: '<rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    chevronDown: '<path d="m6 9 6 6 6-6"/>',
    chevronRight: '<path d="m9 6 6 6-6 6"/>',
    chevronLeft: '<path d="m15 6-6 6 6 6"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    menu: '<path d="M3 6h18M3 12h18M3 18h18"/>',
    panel: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4L21 8"/><path d="M21 3v5h-5"/>',
    alert: '<path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/>',
    arrowUp: '<path d="M12 19V5M5 12l7-7 7 7"/>',
    arrowDown: '<path d="M12 5v14M19 12l-7 7-7-7"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>',
    card: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    phone: '<rect x="6" y="2" width="12" height="20" rx="2.5"/><path d="M11 18h2"/>',
    wallet: '<path d="M20 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h15v13H5a2 2 0 0 1-2-2V5"/><path d="M16 13.5h.01"/>',
    more: '<circle cx="12" cy="5" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="12" cy="19" r="1.2"/>',
    keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M6 13h.01M18 13h.01M8 16h8M10 13h4"/>',
    scan: '<path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"/><path d="M7 8v8M10.5 8v8M14 8v8M17 8v8"/>',
    star: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
    store: '<path d="M3 9 4.5 4h15L21 9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M5 12v8h14v-8M10 20v-5h4v5"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="M9.9 4.2A10 10 0 0 1 12 4c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20"/><path d="M14.1 14.1a3 3 0 0 1-4.2-4.2"/>',
    undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-15-6.7L3 13"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
    trend: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
    layers: '<path d="m12 2 10 5-10 5L2 7z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
    truck: '<path d="M1 4h14v12H1zM15 9h4l4 4v3h-8"/><circle cx="6" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    coffee: '<path d="M17 8h1a4 4 0 0 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4z"/><path d="M7 2v2M11 2v2M15 2v2"/>',
    percent: '<path d="M19 5 5 19"/><circle cx="6.5" cy="6.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/>',
    command: '<path d="M18 3a3 3 0 0 0-3 3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 0 0 0-6z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l4 2"/>',
  };
  App.icon = (name, cls = '') => `<svg class="icon ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ''}</svg>`;

  // ---------------------------------------------------------------- utils
  App.esc = (v) =>
    String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  App.$ = (sel, root = document) => root.querySelector(sel);
  App.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  App.debounce = (fn, ms = 250) => {
    let t;
    return (...args) => {
      clearTimeout(t);
      t = setTimeout(() => fn(...args), ms);
    };
  };
  App.uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  App.r2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  App.initials = (name) =>
    String(name || '?')
      .split(/\s+/)
      .filter((w) => /[\p{L}\d]/u.test(w[0] || ''))
      .slice(0, 2)
      .map((w) => w[0])
      .join('')
      .toUpperCase();
  App.html = (str) => {
    const t = document.createElement('template');
    t.innerHTML = str.trim();
    return t.content.firstElementChild;
  };
  App.can = (role) => !!App.session && (ROLE_RANK[App.session.user.role] || 0) >= (ROLE_RANK[role] || 99);
  App.store = {
    get(key, fallback = null) {
      try {
        const v = localStorage.getItem('sp.' + key);
        return v === null ? fallback : JSON.parse(v);
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem('sp.' + key, JSON.stringify(value));
      } catch (e) {}
    },
    del(key) {
      localStorage.removeItem('sp.' + key);
    },
  };

  // ---------------------------------------------------------------- formatting
  const fmtCache = {};
  function moneyFormatter(decimals) {
    const s = (App.session && App.session.settings) || {};
    const key = `${s.locale}|${s.currency}|${decimals}`;
    if (!fmtCache[key]) {
      try {
        fmtCache[key] = new Intl.NumberFormat(s.locale || 'en-US', {
          style: 'currency',
          currency: s.currency || 'USD',
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        });
      } catch (e) {
        fmtCache[key] = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: decimals, maximumFractionDigits: decimals });
      }
    }
    return fmtCache[key];
  }
  // Full amount, always 2 decimals (totals, tables).
  App.money = (n) => moneyFormatter(2).format(Number(n) || 0);
  // Compact for tiles: drops ".00" on whole amounts.
  App.price = (n) => {
    const v = Number(n) || 0;
    return moneyFormatter(Number.isInteger(v) ? 0 : 2).format(v);
  };
  App.moneyShort = (n) => {
    const v = Number(n) || 0;
    const s = (App.session && App.session.settings) || {};
    try {
      return new Intl.NumberFormat(s.locale || 'en-US', { style: 'currency', currency: s.currency || 'USD', notation: 'compact', maximumFractionDigits: 1 }).format(v);
    } catch (e) {
      return App.money(v);
    }
  };
  App.currencySymbol = () => {
    const parts = moneyFormatter(0).formatToParts(0);
    const p = parts.find((x) => x.type === 'currency');
    return p ? p.value : '$';
  };
  App.number = (n, max = 2) => new Intl.NumberFormat((App.session && App.session.settings.locale) || 'en-US', { maximumFractionDigits: max }).format(Number(n) || 0);
  App.qty = (n) => App.number(n, 3);
  App.parseDate = (s) => (s instanceof Date ? s : new Date(String(s).replace(' ', 'T')));
  App.date = (s, opts = { day: 'numeric', month: 'short', year: 'numeric' }) => {
    if (!s) return '—';
    const d = App.parseDate(s);
    return isNaN(d) ? '—' : d.toLocaleDateString((App.session && App.session.settings.locale) || undefined, opts);
  };
  App.time = (s) => {
    if (!s) return '';
    const d = App.parseDate(s);
    return d.toLocaleTimeString((App.session && App.session.settings.locale) || undefined, { hour: 'numeric', minute: '2-digit' });
  };
  App.dateTime = (s) => (s ? `${App.date(s, { day: 'numeric', month: 'short' })}, ${App.time(s)}` : '—');
  App.ago = (s) => {
    if (!s) return 'never';
    const diff = (Date.now() - App.parseDate(s).getTime()) / 1000;
    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + ' min ago';
    if (diff < 86400) return Math.floor(diff / 3600) + ' h ago';
    if (diff < 86400 * 30) return Math.floor(diff / 86400) + ' d ago';
    return App.date(s);
  };
  App.minutesSince = (s) => Math.max(0, Math.floor((Date.now() - App.parseDate(s).getTime()) / 60000));
  // Today's date at the shop (tenant timezone), as YYYY-MM-DD.
  App.today = (offsetDays = 0) => {
    const tz = (App.session && App.session.settings.timezone) || undefined;
    const d = new Date(Date.now() + offsetDays * 86400000);
    try {
      return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  };
  App.addDays = (ymd, days) => {
    const d = new Date(ymd + 'T12:00:00');
    d.setDate(d.getDate() + days);
    return d.toISOString().slice(0, 10);
  };
  App.ORDER_TYPES = {
    counter: { label: 'Counter', icon: 'bag' },
    'dine-in': { label: 'Dine-in', icon: 'table' },
    takeaway: { label: 'Takeaway', icon: 'coffee' },
    delivery: { label: 'Delivery', icon: 'truck' },
  };
  App.orderTypeLabel = (t) => (App.ORDER_TYPES[t] ? App.ORDER_TYPES[t].label : t || '—');
  App.methodIcon = (m) => {
    const k = String(m || '').toLowerCase();
    if (k.includes('cash')) return 'cash';
    if (k.includes('card')) return 'card';
    if (k.includes('upi') || k.includes('phone')) return 'phone';
    return 'wallet';
  };

  // ---------------------------------------------------------------- lists
  App.list = (name) => (App.session && App.session.lists && App.session.lists[name]) || [];
  App.category = (slug) => App.list('categories').find((c) => c.name === slug);
  App.categoryLabel = (slug) => {
    const c = App.category(slug);
    return c ? c.label || c.name : slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : 'Uncategorised';
  };
  const FALLBACK_COLORS = ['#0F766E', '#8A5A3B', '#C2410C', '#4F46E5', '#BE185D', '#0369A1', '#4D7C0F', '#B42318'];
  App.categoryColor = (slug) => {
    const c = App.category(slug);
    if (c && c.color) return c.color;
    let h = 0;
    for (const ch of String(slug || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return FALLBACK_COLORS[h % FALLBACK_COLORS.length];
  };
  App.CATEGORY_COLORS = ['#0F766E', '#8A5A3B', '#C2410C', '#B42318', '#BE185D', '#4F46E5', '#0369A1', '#4D7C0F', '#6B7280', '#A16207'];

  // ---------------------------------------------------------------- API
  App.api = async function (endpoint, { method = 'GET', body, query } = {}) {
    const url = new URL(endpoint, API_BASE);
    Object.entries(query || {}).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, v);
    });
    let res;
    try {
      res = await fetch(url, {
        method,
        credentials: 'include',
        headers: body ? { 'Content-Type': 'application/json', Accept: 'application/json' } : { Accept: 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch (e) {
      throw new Error('Cannot reach the server. Check your connection and that the POS server is running.');
    }
    let data = null;
    const text = await res.text();
    try {
      data = text ? JSON.parse(text) : null;
    } catch (e) {
      throw new Error('The server sent an unexpected response.');
    }
    if (res.status === 401 && endpoint !== 'auth' && !endpoint.startsWith('admin-')) {
      App.goLogin();
      throw new Error('Your session has ended. Please sign in again.');
    }
    if (!res.ok) throw new Error((data && data.error) || `Request failed (${res.status})`);
    return data;
  };

  App.goLogin = () => {
    const here = location.pathname.split('/').pop() || 'index.html';
    location.href = new URL('login.html', ROOT).href + (here && here !== 'login.html' ? '?next=' + encodeURIComponent(here) : '');
  };
  App.homeFor = (role) => (role === 'cashier' ? 'pos-billing.html' : 'index.html');

  // ---------------------------------------------------------------- toast
  App.toast = function (message, type = 'success') {
    let host = App.$('.toasts');
    if (!host) {
      host = App.html('<div class="toasts" role="status" aria-live="polite"></div>');
      document.body.appendChild(host);
    }
    const el = App.html(`<div class="toast ${type === 'error' ? 'is-error' : ''}">${App.icon(type === 'error' ? 'alert' : 'check')}<span>${App.esc(message)}</span></div>`);
    host.appendChild(el);
    setTimeout(() => {
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 220);
    }, type === 'error' ? 4500 : 2600);
  };
  App.error = (e) => App.toast(e && e.message ? e.message : String(e), 'error');

  // ---------------------------------------------------------------- modal / drawer
  const openModals = [];
  App.modal = function ({ title = '', subtitle = '', body = '', footer = null, size = '', drawer = false, dismissible = true, onClose, className = '' } = {}) {
    const overlay = App.html(`
      <div class="overlay ${drawer ? 'is-drawer' : ''}">
        <div class="modal ${size ? 'modal-' + size : ''} ${className}" role="dialog" aria-modal="true" tabindex="-1" ${title ? 'aria-label="' + App.esc(title) + '"' : ''}>
          ${title ? `<div class="modal-head"><div><h2>${App.esc(title)}</h2>${subtitle ? `<p>${subtitle}</p>` : ''}</div>
            <button class="btn btn-ghost btn-icon btn-sm" data-close aria-label="Close">${App.icon('x')}</button></div>` : ''}
          <div class="modal-body"></div>
          ${footer !== null ? '<div class="modal-foot"></div>' : ''}
        </div>
      </div>`);
    const modalEl = overlay.querySelector('.modal');
    const bodyEl = overlay.querySelector('.modal-body');
    if (typeof body === 'string') bodyEl.innerHTML = body;
    else if (body) bodyEl.appendChild(body);
    if (footer !== null) {
      const f = overlay.querySelector('.modal-foot');
      if (typeof footer === 'string') f.innerHTML = footer;
      else f.appendChild(footer);
    }
    const prevFocus = document.activeElement;
    const api = {
      el: modalEl,
      overlay,
      body: bodyEl,
      $: (s) => modalEl.querySelector(s),
      $$: (s) => Array.from(modalEl.querySelectorAll(s)),
      close(result) {
        if (api.closed) return;
        api.closed = true;
        overlay.remove();
        openModals.splice(openModals.indexOf(api), 1);
        if (prevFocus && prevFocus.focus) prevFocus.focus();
        if (onClose) onClose(result);
      },
      dismissible,
    };
    overlay.addEventListener('mousedown', (e) => {
      if (e.target === overlay && api.dismissible) api.close();
    });
    overlay.addEventListener('click', (e) => {
      if (e.target.closest('[data-close]')) api.close();
    });
    document.body.appendChild(overlay);
    openModals.push(api);
    setTimeout(() => {
      const f = modalEl.querySelector('[autofocus], .modal-body input:not([type=hidden]):not([readonly]), .modal-body select, .modal-body textarea');
      if (f) f.focus();
      else modalEl.focus({ preventScroll: true });
    }, 30);
    return api;
  };
  App.topModal = () => openModals[openModals.length - 1];

  App.confirm = function ({ title = 'Are you sure?', message = '', confirmText = 'Confirm', danger = false, input = null } = {}) {
    return new Promise((resolve) => {
      const m = App.modal({
        title,
        size: 'sm',
        body: `${message ? `<p class="muted">${message}</p>` : ''}${
          input ? `<div class="field" style="margin-top:14px"><label>${App.esc(input.label)}</label><input class="input" data-confirm-input placeholder="${App.esc(input.placeholder || '')}" value="${App.esc(input.value || '')}"></div>` : ''
        }`,
        footer: `<button class="btn" data-close>Cancel</button><button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" data-ok>${App.esc(confirmText)}</button>`,
        onClose: (r) => resolve(r === undefined ? false : r),
      });
      const ok = () => m.close(input ? m.$('[data-confirm-input]').value.trim() || input.fallback || '' : true);
      m.$('[data-ok]').addEventListener('click', ok);
      if (input) m.$('[data-confirm-input]').addEventListener('keydown', (e) => e.key === 'Enter' && ok());
      else setTimeout(() => m.$('[data-ok]').focus(), 40);
    });
  };

  // Serialises a form's named fields. Checkboxes → bool, data-type="number" → number.
  App.formData = (form) => {
    const out = {};
    App.$$('[name]', form).forEach((el) => {
      if (el.type === 'checkbox') out[el.name] = el.checked;
      else if (el.dataset.type === 'number') out[el.name] = el.value === '' ? 0 : Number(el.value);
      else out[el.name] = el.value.trim();
    });
    return out;
  };
  App.busy = async (btn, fn) => {
    if (!btn) return fn();
    const html = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span>${btn.dataset.busy ? App.esc(btn.dataset.busy) : ''}`;
    try {
      return await fn();
    } finally {
      btn.disabled = false;
      btn.innerHTML = html;
    }
  };

  // ---------------------------------------------------------------- menu
  App.menu = function (anchor, items, { header = '' } = {}) {
    App.$$('.menu').forEach((m) => m.remove());
    const el = App.html(`<div class="menu" role="menu">${header}</div>`);
    items.forEach((it) => {
      if (it === '-') return el.appendChild(document.createElement('hr'));
      const b = App.html(`<button role="menuitem" class="${it.danger ? 'danger' : ''}">${it.icon ? App.icon(it.icon) : ''}<span>${App.esc(it.label)}</span>${it.kbd ? `<span class="kbd" style="margin-left:auto">${it.kbd}</span>` : ''}</button>`);
      b.addEventListener('click', () => {
        close();
        it.onClick && it.onClick();
      });
      el.appendChild(b);
    });
    document.body.appendChild(el);
    const r = anchor.getBoundingClientRect();
    const w = el.offsetWidth;
    el.style.top = Math.min(r.bottom + 6, innerHeight - el.offsetHeight - 8) + 'px';
    el.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
    const close = () => {
      el.remove();
      document.removeEventListener('mousedown', outside, true);
    };
    const outside = (e) => {
      if (!el.contains(e.target) && !anchor.contains(e.target)) close();
    };
    setTimeout(() => document.addEventListener('mousedown', outside, true));
    return { close };
  };

  // ---------------------------------------------------------------- keyboard
  App.onKey = (fn) => App.keyHandlers.push(fn);
  App.isTyping = (e) => {
    const t = e.target;
    return t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable);
  };
  document.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (App.session) App.openPalette();
      return;
    }
    if (e.key === 'Escape') {
      const menu = App.$('.menu');
      if (menu) return menu.remove();
      const m = App.topModal();
      if (m && m.dismissible) {
        e.preventDefault();
        return m.close();
      }
    }
    if (App.topModal() && !e.__forModal) return; // page shortcuts pause while a dialog is open
    for (const fn of App.keyHandlers) if (fn(e) === true) return;
  });

  // ---------------------------------------------------------------- bill calculator
  // Must stay identical to api/_backend/bill.js.
  App.calcBill = function (items, billDiscount, settings) {
    const s = settings || (App.session && App.session.settings) || {};
    const inclusive = !!s.pricesIncludeTax;
    const lines = [];
    let subtotal = 0;
    let net0Sum = 0;
    for (const item of items) {
      const price = Math.max(0, Number(item.price) || 0);
      const qty = Math.max(0, Number(item.quantity) || 0);
      const gross = App.r2(price * qty);
      const lineDiscount = Math.min(gross, Math.max(0, App.r2(item.discount || 0)));
      const net0 = App.r2(gross - lineDiscount);
      lines.push({ ...item, gross, lineDiscount, net0, taxRate: Math.max(0, Number(item.taxRate) || 0) });
      subtotal += gross;
      net0Sum += net0;
    }
    const bd = billDiscount || {};
    const value = Math.max(0, Number(bd.value) || 0);
    let billDisc = bd.type === 'percent' ? (net0Sum * Math.min(value, 100)) / 100 : Math.min(value, net0Sum);
    billDisc = App.r2(billDisc);

    let allocated = 0;
    let tax = 0;
    let raw = 0;
    let discount = 0;
    const taxByRate = {};
    lines.forEach((line, i) => {
      let share;
      if (i === lines.length - 1) share = App.r2(billDisc - allocated);
      else {
        share = net0Sum > 0 ? App.r2((billDisc * line.net0) / net0Sum) : 0;
        allocated += share;
      }
      const net = Math.max(0, App.r2(line.net0 - share));
      const rate = line.taxRate;
      let lineTax, lineTotal;
      if (inclusive) {
        lineTax = App.r2(net - net / (1 + rate / 100));
        lineTotal = net;
      } else {
        lineTax = App.r2((net * rate) / 100);
        lineTotal = App.r2(net + lineTax);
      }
      line.discount = App.r2(line.lineDiscount + share);
      line.taxAmount = lineTax;
      line.total = lineTotal;
      tax += lineTax;
      raw += lineTotal;
      discount += line.discount;
      if (rate > 0) {
        taxByRate[rate] = taxByRate[rate] || { rate, taxable: 0, tax: 0 };
        taxByRate[rate].taxable = App.r2(taxByRate[rate].taxable + lineTotal - lineTax);
        taxByRate[rate].tax = App.r2(taxByRate[rate].tax + lineTax);
      }
    });
    raw = App.r2(raw);
    const total = s.roundTotals ? Math.round(raw) : raw;
    return {
      lines,
      subtotal: App.r2(subtotal),
      discount: App.r2(discount),
      tax: App.r2(tax),
      roundOff: App.r2(total - raw),
      total: App.r2(total),
      taxByRate: Object.values(taxByRate).sort((a, b) => a.rate - b.rate),
      itemCount: lines.reduce((n, l) => n + (Number(l.quantity) || 0), 0),
    };
  };

  // ---------------------------------------------------------------- receipts
  App.receiptHTML = function (sale) {
    const s = App.session.settings;
    const esc = App.esc;
    const m = App.money;
    const rows = (a, b, cls = '') => `<div class="rw ${cls}"><span>${a}</span><span>${b}</span></div>`;
    const taxRows = {};
    (sale.items || []).forEach((it) => {
      if (it.taxRate > 0) {
        taxRows[it.taxRate] = taxRows[it.taxRate] || 0;
        taxRows[it.taxRate] += it.taxAmount;
      }
    });
    const ctx = [App.orderTypeLabel(sale.orderType), sale.tableName ? 'Table ' + esc(sale.tableName) : ''].filter(Boolean).join(' · ');
    return `
      <div class="c b big">${esc(s.businessName || 'Receipt')}</div>
      ${s.address ? `<div class="c">${esc(s.address)}</div>` : ''}
      ${s.phone ? `<div class="c">${esc(s.phone)}</div>` : ''}
      ${s.taxId ? `<div class="c">${esc(s.taxLabel || 'Tax')} No: ${esc(s.taxId)}</div>` : ''}
      ${s.receiptHeader ? `<div class="c" style="margin-top:4px">${esc(s.receiptHeader)}</div>` : ''}
      <div class="rule"></div>
      ${rows('Invoice', `<b>${esc(sale.invoiceNumber)}</b>`)}
      ${rows('Date', esc(App.date(sale.createdAt, { day: '2-digit', month: 'short', year: 'numeric' })) + ' ' + esc(App.time(sale.createdAt)))}
      ${rows('Order', ctx)}
      ${sale.cashierName ? rows('Cashier', esc(sale.cashierName)) : ''}
      ${sale.customerName && sale.customerName !== 'Walk-in' ? rows('Customer', esc(sale.customerName) + (sale.customerPhone ? '<br>' + esc(sale.customerPhone) : '')) : ''}
      <div class="rule"></div>
      ${(sale.items || [])
        .map(
          (it) => `
        <div>${esc(it.name)}</div>
        ${rows(`&nbsp;&nbsp;${App.qty(it.quantity)} × ${m(it.price)}`, m(it.price * it.quantity))}
        ${it.note ? `<div>&nbsp;&nbsp;<i>${esc(it.note)}</i></div>` : ''}`
        )
        .join('')}
      <div class="rule"></div>
      ${rows('Subtotal', m(sale.subtotal))}
      ${sale.discount > 0 ? rows('Discount', '−' + m(sale.discount)) : ''}
      ${
        s.showTaxBreakdown && Object.keys(taxRows).length
          ? Object.entries(taxRows)
              .map(([rate, amt]) => rows(`${esc(s.taxLabel || 'Tax')} ${App.number(rate)}%${s.pricesIncludeTax ? ' (incl.)' : ''}`, m(amt)))
              .join('')
          : sale.tax > 0
          ? rows(esc(s.taxLabel || 'Tax') + (s.pricesIncludeTax ? ' (incl.)' : ''), m(sale.tax))
          : ''
      }
      ${sale.roundOff ? rows('Round off', (sale.roundOff > 0 ? '+' : '−') + m(Math.abs(sale.roundOff))) : ''}
      <div class="rule"></div>
      ${rows('<b class="big">TOTAL</b>', `<b class="big">${m(sale.total)}</b>`)}
      ${(sale.payments || []).map((p) => rows(esc(p.method), m(p.amount + (p.method.toLowerCase() === 'cash' ? sale.changeDue : 0)))).join('')}
      ${sale.changeDue > 0 ? rows('Change', m(sale.changeDue)) : ''}
      ${sale.pointsEarned > 0 ? `<div class="rule"></div>${rows('Points earned', '+' + sale.pointsEarned)}` : ''}
      ${sale.status === 'refunded' ? `<div class="rule"></div><div class="c b">*** REFUNDED ${esc(App.date(sale.refundedAt))} ***</div>` : ''}
      <div class="rule"></div>
      <div class="c">${esc(s.receiptFooter || 'Thank you!')}</div>`;
  };

  App.printHTML = function (inner, { width = '80', title = 'Print' } = {}) {
    const paper = width === 'a4' ? 'A4' : `${width}mm auto`;
    const bodyW = width === 'a4' ? '180mm' : width === '58' ? '48mm' : '72mm';
    const doc = `<!doctype html><html><head><meta charset="utf-8"><title>${App.esc(title)}</title><style>
      @page { size: ${paper}; margin: ${width === 'a4' ? '15mm' : '3mm'}; }
      * { box-sizing: border-box; }
      body { margin: 0; width: ${bodyW}; font: 12px/1.45 "JetBrains Mono", Consolas, "Courier New", monospace; color: #000; }
      .c { text-align: center; } .b { font-weight: 700; } .big { font-size: 14px; font-weight: 700; }
      .rule { border-top: 1px dashed #000; margin: 6px 0; }
      .rw { display: flex; justify-content: space-between; gap: 8px; }
      table { width: 100%; border-collapse: collapse; } td, th { padding: 2px 0; text-align: left; } .r { text-align: right; }
      h1 { font-size: 16px; margin: 0 0 4px; } h2 { font-size: 13px; margin: 10px 0 4px; }
    </style></head><body>${inner}</body></html>`;
    let frame = App.$('.print-frame');
    if (frame) frame.remove();
    frame = document.createElement('iframe');
    frame.className = 'print-frame';
    document.body.appendChild(frame);
    const d = frame.contentDocument;
    d.open();
    d.write(doc);
    d.close();
    setTimeout(() => {
      frame.contentWindow.focus();
      frame.contentWindow.print();
    }, 150);
  };
  App.printReceipt = (sale) => App.printHTML(App.receiptHTML(sale), { width: App.session.settings.receiptWidth || '80', title: sale.invoiceNumber });

  // ---------------------------------------------------------------- CSV
  App.downloadCSV = function (filename, rows) {
    const csv = rows
      .map((r) =>
        r
          .map((v) => {
            const s = v === null || v === undefined ? '' : String(v);
            return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
          })
          .join(',')
      )
      .join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 500);
  };
  App.parseCSV = function (text) {
    const rows = [];
    let row = [];
    let cell = '';
    let quoted = false;
    text = text.replace(/^﻿/, '');
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quoted) {
        if (c === '"' && text[i + 1] === '"') {
          cell += '"';
          i++;
        } else if (c === '"') quoted = false;
        else cell += c;
      } else if (c === '"') quoted = true;
      else if (c === ',') {
        row.push(cell);
        cell = '';
      } else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else cell += c;
    }
    if (cell !== '' || row.length) {
      row.push(cell);
      rows.push(row);
    }
    return rows.filter((r) => r.some((c) => c.trim() !== ''));
  };

  // ---------------------------------------------------------------- charts
  // A "nice" tick step (1, 2, 5 × 10^n) for roughly `count` intervals.
  function niceStep(max, count, integer) {
    if (max <= 0) return 1;
    const raw = max / count;
    const exp = Math.pow(10, Math.floor(Math.log10(raw)));
    const f = raw / exp;
    const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * exp;
    return integer ? Math.max(1, Math.round(step)) : step;
  }
  function compactNum(v) {
    if (Math.abs(v) >= 1e7 && (App.session?.settings.locale || '').endsWith('IN')) return App.number(v / 1e7, 1) + 'Cr';
    if (Math.abs(v) >= 1e5 && (App.session?.settings.locale || '').endsWith('IN')) return App.number(v / 1e5, 1) + 'L';
    if (Math.abs(v) >= 1e6) return App.number(v / 1e6, 1) + 'M';
    if (Math.abs(v) >= 1e4) return App.number(v / 1e3, 0) + 'K';
    return App.number(v, 0);
  }
  // Single-series column chart: thin rounded columns, hairline grid, hover tooltip.
  App.columnChart = function (host, data, { height = 220, format = App.money, highlightLast = false } = {}) {
    host.classList.add('chart');
    const width = Math.max(host.clientWidth, 280);
    const padL = 44, padR = 8, padT = 12, padB = 26;
    const plotW = width - padL - padR;
    const plotH = height - padT - padB;
    const dataMax = Math.max(...data.map((d) => d.value), 0);
    const step = niceStep(dataMax, 4, data.every((d) => Number.isInteger(d.value)));
    const ticks = Math.max(1, Math.ceil(dataMax / step));
    const max = step * ticks;
    const band = plotW / Math.max(data.length, 1);
    const barW = Math.min(24, Math.max(4, band * 0.62));
    const labelEvery = Math.ceil(data.length / Math.max(1, Math.floor(plotW / 52)));
    let svg = `<svg viewBox="0 0 ${width} ${height}" height="${height}" role="img">`;
    for (let i = 0; i <= ticks; i++) {
      const v = (max / ticks) * i;
      const y = padT + plotH - (v / max) * plotH;
      svg += `<line class="grid-line" x1="${padL}" x2="${width - padR}" y1="${y}" y2="${y}"/>`;
      svg += `<text class="axis-text" x="${padL - 8}" y="${y + 4}" text-anchor="end">${compactNum(v)}</text>`;
    }
    data.forEach((d, i) => {
      const x = padL + band * i + (band - barW) / 2;
      const h = d.value > 0 ? Math.max(2, (d.value / max) * plotH) : 0;
      const y = padT + plotH - h;
      const r = Math.min(4, h / 2, barW / 2);
      const path = h > 0 ? `M${x},${y + h} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${y + h} Z` : '';
      svg += `<rect class="bar-hit" data-i="${i}" x="${padL + band * i}" y="${padT}" width="${band}" height="${plotH}"/>`;
      if (path) svg += `<path class="bar ${highlightLast && i !== data.length - 1 ? 'is-dim' : ''}" data-bar="${i}" d="${path}"/>`;
      if (i % labelEvery === 0 || i === data.length - 1)
        svg += `<text class="axis-text" x="${padL + band * i + band / 2}" y="${height - 6}" text-anchor="middle">${App.esc(d.label)}</text>`;
    });
    svg += '</svg>';
    host.innerHTML = svg + '<div class="chart-tip hidden"></div>';
    const tip = host.querySelector('.chart-tip');
    host.querySelectorAll('.bar-hit').forEach((hit) => {
      const i = +hit.dataset.i;
      const d = data[i];
      hit.addEventListener('mouseenter', () => {
        host.querySelectorAll('.bar').forEach((b) => b.classList.toggle('is-hover', +b.dataset.bar === i));
        tip.innerHTML = `${App.esc(d.tipLabel || d.label)}<b>${format(d.value)}</b>${d.sub ? `<span>${App.esc(d.sub)}</span>` : ''}`;
        const x = ((padL + band * i + band / 2) / width) * host.clientWidth;
        const y = padT + plotH - (d.value / max) * plotH;
        tip.style.left = x + 'px';
        tip.style.top = y + 'px';
        tip.classList.remove('hidden');
      });
      hit.addEventListener('mouseleave', () => {
        tip.classList.add('hidden');
        host.querySelectorAll('.bar').forEach((b) => b.classList.remove('is-hover'));
      });
    });
  };
  // Segmented "parts of a whole" bar + legend (fixed categorical order).
  App.segmentChart = function (host, parts, { format = App.money } = {}) {
    const total = parts.reduce((s, p) => s + p.value, 0);
    if (!total) {
      host.innerHTML = '<p class="muted small">No payments in this period.</p>';
      return;
    }
    const colors = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)'];
    const shown = parts.slice(0, 5);
    if (parts.length > 5) shown.push({ label: 'Other', value: parts.slice(5).reduce((s, p) => s + p.value, 0) });
    host.innerHTML = `
      <div class="seg-bar" role="img" aria-label="${App.esc(shown.map((p) => `${p.label} ${Math.round((p.value / total) * 100)}%`).join(', '))}">
        ${shown.map((p, i) => `<div style="flex:${p.value};background:${colors[i]}" title="${App.esc(p.label)}: ${App.esc(format(p.value))}">${p.value / total > 0.14 ? Math.round((p.value / total) * 100) + '%' : ''}</div>`).join('')}
      </div>
      <div class="legend">
        ${shown.map((p, i) => `<div class="legend-row"><span class="chip-dot" style="background:${colors[i]}"></span><span>${App.esc(p.label)}</span><span class="val">${format(p.value)}</span><span class="pct">${Math.round((p.value / total) * 100)}%</span></div>`).join('')}
      </div>`;
  };

  // ---------------------------------------------------------------- date range picker
  App.rangePresets = () => {
    const t = App.today();
    const monthStart = t.slice(0, 8) + '01';
    return {
      today: { label: 'Today', from: t, to: t },
      yesterday: { label: 'Yesterday', from: App.addDays(t, -1), to: App.addDays(t, -1) },
      '7d': { label: 'Last 7 days', from: App.addDays(t, -6), to: t },
      '30d': { label: 'Last 30 days', from: App.addDays(t, -29), to: t },
      month: { label: 'This month', from: monthStart, to: t },
    };
  };
  App.rangePicker = function (host, { preset = 'today', onChange, allowed } = {}) {
    const presets = App.rangePresets();
    const keys = allowed || Object.keys(presets);
    let state = { preset, ...presets[preset] };
    host.innerHTML = `
      <div class="row" style="flex-wrap:wrap">
        <div class="segmented">${keys.map((k) => `<button data-p="${k}">${presets[k].label}</button>`).join('')}${allowed ? '' : '<button data-p="custom">Custom</button>'}</div>
        <div class="row custom-range hidden">
          <input class="input" type="date" data-from style="width:auto;height:38px">
          <span class="muted">to</span>
          <input class="input" type="date" data-to style="width:auto;height:38px">
        </div>
      </div>`;
    const from = host.querySelector('[data-from]');
    const to = host.querySelector('[data-to]');
    const sync = () => {
      host.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('active', b.dataset.p === state.preset));
      host.querySelector('.custom-range').classList.toggle('hidden', state.preset !== 'custom');
      from.value = state.from;
      to.value = state.to;
    };
    host.addEventListener('click', (e) => {
      const b = e.target.closest('[data-p]');
      if (!b) return;
      state = b.dataset.p === 'custom' ? { ...state, preset: 'custom' } : { preset: b.dataset.p, ...presets[b.dataset.p] };
      sync();
      if (state.preset !== 'custom') onChange && onChange(state);
    });
    [from, to].forEach((inp) =>
      inp.addEventListener('change', () => {
        if (!from.value || !to.value) return;
        state = { preset: 'custom', from: from.value <= to.value ? from.value : to.value, to: from.value <= to.value ? to.value : from.value, label: 'Custom' };
        sync();
        onChange && onChange(state);
      })
    );
    sync();
    return { get: () => state };
  };
  App.rangeLabel = (r) =>
    r.preset && r.preset !== 'custom' ? r.label || App.rangePresets()[r.preset].label : r.from === r.to ? App.date(r.from) : `${App.date(r.from, { day: 'numeric', month: 'short' })} – ${App.date(r.to)}`;

  // ---------------------------------------------------------------- shell
  const NAV = [
    { href: 'index.html', label: 'Dashboard', icon: 'dashboard', role: 'manager' },
    { group: 'Sell' },
    { href: 'pos-billing.html', label: 'Billing', icon: 'pos', role: 'cashier', kbd: 'F1' },
    { href: 'sales.html', label: 'Sales', icon: 'receipt', role: 'cashier' },
    { href: 'customers.html', label: 'Customers', icon: 'users', role: 'cashier' },
    { group: 'Catalogue' },
    { href: 'products.html', label: 'Products', icon: 'box', role: 'manager' },
    { href: 'inventory.html', label: 'Inventory', icon: 'boxes', role: 'manager' },
    { group: 'Business' },
    { href: 'reports.html', label: 'Reports', icon: 'chart', role: 'manager' },
    { href: 'settings.html', label: 'Settings', icon: 'settings', role: 'admin' },
  ];
  App.NAV = NAV;

  App.applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    App.store.set('theme', t);
  };
  App.toggleTheme = () => App.applyTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');

  function renderShell(opts) {
    const { user, settings } = App.session;
    const page = location.pathname.split('/').pop() || 'index.html';
    const visibleNav = NAV.filter((n, i) => {
      if (n.group) {
        const next = NAV.slice(i + 1);
        const until = next.findIndex((x) => x.group);
        return (until === -1 ? next : next.slice(0, until)).some((x) => App.can(x.role));
      }
      return App.can(n.role);
    });
    const collapsedPref = App.store.get('collapsed');
    const collapsed = collapsedPref === null ? !!opts.collapse : collapsedPref;
    document.body.innerHTML = `
      <div class="app ${collapsed ? 'is-collapsed' : ''}">
        <aside class="sidebar" aria-label="Main navigation">
          <div class="brand">
            <div class="brand-mark">s</div>
            <div class="brand-text"><div class="brand-name truncate">${App.esc(settings.businessName || 'simplepos')}</div><div class="brand-sub">simplepos</div></div>
          </div>
          <nav class="nav">
            ${visibleNav
              .map((n) =>
                n.group
                  ? `<div class="nav-label">${n.group}</div>`
                  : `<a href="${n.href}" class="${n.href === page ? 'active' : ''}" title="${n.label}">${App.icon(n.icon)}<span>${n.label}</span>${n.kbd ? `<span class="kbd">${n.kbd}</span>` : ''}</a>`
              )
              .join('')}
          </nav>
          <div class="sidebar-foot">
            <button class="sidebar-btn" data-act="collapse" title="Collapse sidebar">${App.icon('panel')}<span>Collapse</span></button>
          </div>
        </aside>
        <div class="main">
          <header class="topbar">
            <button class="btn btn-ghost btn-icon menu-btn" data-act="nav" aria-label="Open menu">${App.icon('menu')}</button>
            <div class="grow">
              ${opts.fullBleed
                ? `<h1 class="truncate">${App.esc(opts.title || '')}</h1>`
                : `<div class="crumbs truncate"><span>${App.esc(settings.businessName || 'simplepos')}</span>${App.icon('chevronRight', 'icon-sm')}<b>${App.esc(opts.title || '')}</b></div>`}
            </div>
            <div class="topbar-extra row"></div>
            <button class="btn btn-ghost btn-sm" data-act="palette" title="Search & jump (Ctrl K)">${App.icon('search', 'icon-sm')}<span class="kbd">Ctrl K</span></button>
            <button class="btn btn-ghost btn-icon btn-sm" data-act="theme" title="Toggle dark mode">${App.icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 'icon-sm')}</button>
            <button class="user-chip" data-act="user" aria-haspopup="menu">
              <span class="avatar">${App.esc(App.initials(user.name || user.username))}</span>
              <span class="who"><b>${App.esc(user.name || user.username)}</b><small>${App.esc(user.role)}</small></span>
            </button>
          </header>
          <div id="view" class="${opts.fullBleed ? '' : 'content'}"></div>
        </div>
      </div>`;
    const app = App.$('.app');
    App.$('[data-act="collapse"]').addEventListener('click', () => {
      app.classList.toggle('is-collapsed');
      App.store.set('collapsed', app.classList.contains('is-collapsed'));
      window.dispatchEvent(new Event('resize'));
    });
    App.$('[data-act="nav"]').addEventListener('click', (e) => {
      e.stopPropagation();
      app.classList.toggle('nav-open');
    });
    document.addEventListener('click', (e) => {
      if (app.classList.contains('nav-open') && !e.target.closest('.sidebar')) app.classList.remove('nav-open');
    });
    App.$('[data-act="palette"]').addEventListener('click', () => App.openPalette());
    App.$('[data-act="theme"]').addEventListener('click', (e) => {
      App.toggleTheme();
      e.currentTarget.innerHTML = App.icon(document.documentElement.dataset.theme === 'dark' ? 'sun' : 'moon', 'icon-sm');
      window.dispatchEvent(new Event('themechange'));
    });
    App.$('[data-act="user"]').addEventListener('click', (e) => {
      App.menu(e.currentTarget, [
        { label: 'Change password', icon: 'lock', onClick: changePassword },
        { label: 'Keyboard shortcuts', icon: 'keyboard', onClick: showShortcuts },
        '-',
        { label: 'Sign out', icon: 'logout', danger: true, onClick: App.logout },
      ], { header: `<div class="menu-head"><b>${App.esc(user.name)}</b><small>@${App.esc(user.username)} · ${App.esc(user.role)}</small></div>` });
    });
    App.onKey((e) => {
      if (e.key === 'F1') {
        e.preventDefault();
        if (page !== 'pos-billing.html') location.href = 'pos-billing.html';
        return true;
      }
    });
  }
  App.topbarExtra = (html) => {
    const el = App.$('.topbar-extra');
    el.innerHTML = html;
    return el;
  };

  App.logout = async () => {
    try {
      await App.api('auth', { method: 'POST', body: { action: 'logout' } });
    } catch (e) {}
    location.href = new URL('login.html', ROOT).href;
  };

  function changePassword() {
    const m = App.modal({
      title: 'Change password',
      size: 'sm',
      body: `<form class="stack" id="pwForm">
        <div class="field"><label>Current password</label><input class="input" type="password" name="currentPassword" autocomplete="current-password" required></div>
        <div class="field"><label>New password</label><input class="input" type="password" name="newPassword" autocomplete="new-password" minlength="8" required><span class="hint">At least 8 characters.</span></div>
        <div class="form-error hidden"></div></form>`,
      footer: '<button class="btn" data-close>Cancel</button><button class="btn btn-primary" form="pwForm" type="submit">Update password</button>',
    });
    m.$('#pwForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const err = m.$('.form-error');
      try {
        await App.busy(m.el.querySelector('[type=submit]'), () => App.api('auth', { method: 'POST', body: { action: 'changePassword', ...App.formData(e.target) } }));
        m.close();
        App.toast('Password updated');
      } catch (ex) {
        err.textContent = ex.message;
        err.classList.remove('hidden');
      }
    });
  }

  function showShortcuts() {
    const rows = [
      ['Ctrl K', 'Search pages & actions'],
      ['F1', 'Go to billing'],
      ['/ or F2', 'Focus product search (billing)'],
      ['Enter', 'Add the highlighted product'],
      ['F4', 'Hold / save the order'],
      ['F6', 'Choose customer'],
      ['F8', 'Bill discount'],
      ['F9 or Ctrl Enter', 'Take payment'],
      ['Alt 1–4', 'Switch order type'],
      ['Esc', 'Close dialog / clear search'],
    ];
    App.modal({
      title: 'Keyboard shortcuts',
      subtitle: 'Barcode scanners work anywhere on the billing screen.',
      body: `<table class="table">${rows.map(([k, d]) => `<tr><td style="width:150px">${k.split(' or ').map((x) => `<span class="kbd">${x}</span>`).join(' ')}</td><td>${d}</td></tr>`).join('')}</table>`,
    });
  }
  App.showShortcuts = showShortcuts;

  // ---------------------------------------------------------------- command palette
  App.paletteSources = [];
  App.openPalette = function () {
    if (App.$('.palette')) return;
    const base = [
      ...NAV.filter((n) => n.href && App.can(n.role)).map((n) => ({ group: 'Go to', label: n.label, icon: n.icon, run: () => (location.href = n.href) })),
      { group: 'Actions', label: 'New sale', icon: 'plus', run: () => (location.href = 'pos-billing.html') },
      { group: 'Actions', label: 'Toggle dark mode', icon: 'moon', run: () => App.toggleTheme() },
      { group: 'Actions', label: 'Keyboard shortcuts', icon: 'keyboard', run: showShortcuts },
      { group: 'Actions', label: 'Change password', icon: 'lock', run: changePassword },
      { group: 'Actions', label: 'Sign out', icon: 'logout', run: App.logout },
    ];
    const m = App.modal({
      className: 'palette',
      body: `<div class="palette-search">${App.icon('search')}<input class="palette-input" placeholder="Search pages, actions${App.paletteSources.length ? ', products' : ''}…" autofocus></div><div class="palette-list"></div>`,
    });
    m.body.style.padding = '0';
    const input = m.$('.palette-input');
    const list = m.$('.palette-list');
    let items = [];
    let active = 0;
    const render = () => {
      const q = input.value.trim().toLowerCase();
      items = base.filter((i) => !q || i.label.toLowerCase().includes(q));
      App.paletteSources.forEach((src) => (items = items.concat(src(q))));
      items = items.slice(0, 40);
      active = Math.min(active, Math.max(items.length - 1, 0));
      let lastGroup = '';
      list.innerHTML = items.length
        ? items
            .map((it, i) => {
              const g = it.group !== lastGroup ? `<div class="palette-group">${App.esc(it.group)}</div>` : '';
              lastGroup = it.group;
              return `${g}<div class="palette-item ${i === active ? 'active' : ''}" data-i="${i}">${App.icon(it.icon || 'chevronRight')}<span>${App.esc(it.label)}</span>${it.hint ? `<small>${App.esc(it.hint)}</small>` : ''}</div>`;
            })
            .join('')
        : '<div class="empty"><p>No matches</p></div>';
    };
    const run = (i) => {
      const it = items[i];
      if (!it) return;
      m.close();
      it.run();
    };
    input.addEventListener('input', () => {
      active = 0;
      render();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') active = Math.min(active + 1, items.length - 1);
      else if (e.key === 'ArrowUp') active = Math.max(active - 1, 0);
      else if (e.key === 'Enter') return run(active);
      else return;
      e.preventDefault();
      render();
      list.querySelector('.active')?.scrollIntoView({ block: 'nearest' });
    });
    list.addEventListener('click', (e) => {
      const el = e.target.closest('.palette-item');
      if (el) run(+el.dataset.i);
    });
    render();
  };

  // ---------------------------------------------------------------- boot
  App.boot = async function (opts = {}) {
    App.applyTheme(App.store.get('theme', document.documentElement.dataset.theme || 'light'));
    if (location.protocol === 'file:') {
      document.body.innerHTML = `<div class="page-loading"><div class="empty">${App.icon('info')}<h3>Open simplepos through its server</h3><p>This page was opened as a file, so it can't reach the POS server. Run <b>start-windows.bat</b> in the project folder, or open <a href="http://127.0.0.1:8080/login.html">http://127.0.0.1:8080</a>.</p></div></div>`;
      return new Promise(() => {});
    }
    let session;
    try {
      session = await App.api('auth');
    } catch (e) {
      document.body.innerHTML = `<div class="page-loading"><div class="empty">${App.icon('alert')}<h3>Can't connect</h3><p>${App.esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
      throw e;
    }
    if (!session || !session.user) {
      App.goLogin();
      return new Promise(() => {});
    }
    App.session = session;
    if (opts.title) document.title = `${opts.title} · ${session.settings.businessName || 'simplepos'}`;
    renderShell(opts);
    if (opts.role && !App.can(opts.role)) {
      App.$('#view').innerHTML = `<div class="card"><div class="empty">${App.icon('lock')}<h3>You don't have access to this page</h3><p>Ask the business owner for a ${App.esc(opts.role)} account if you need it.</p><a class="btn btn-primary" href="${App.homeFor(session.user.role)}">Go to ${session.user.role === 'cashier' ? 'billing' : 'dashboard'}</a></div></div>`;
      return new Promise(() => {}); // stop the page script here, quietly
    }
    return session;
  };

  // Refreshes lists (categories, tables, …) after they change in settings.
  App.reloadLists = async () => {
    const s = await App.api('auth');
    App.session.lists = s.lists;
    App.session.settings = s.settings;
  };

  // Initial theme as early as possible (pages also inline this in <head>).
  const t = App.store.get('theme');
  if (t) document.documentElement.dataset.theme = t;
})();
