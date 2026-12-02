// API router. One entry point for every endpoint, used by the Vercel function
// (api/[endpoint].js) and the local dev server (dev-server.js).
//
//   /api/<endpoint>?…   endpoint ∈ auth, products, stock, sales, customers, lists,
//                       settings, users, orders, reports, admin-auth, admin-tenants
'use strict';

const bcrypt = require('bcryptjs');
const { HttpError, fail, readBody, send, parseCookies, cookieHeader, signToken, verifyToken, todayIn, validDate, str, bool } = require('./lib');
const { Settings, Tenants, Lists, Users, Products, Stock, Customers, OpenOrders, Admins } = require('./models');
const { Sales, Reports } = require('./sales');
const { tx } = require('./db');

const ROLE_RANK = { cashier: 1, manager: 2, admin: 3 };
const SESSION_DAYS = 7;
const TENANT_COOKIE = 'sp_session';
const ADMIN_COOKIE = 'sp_admin';

const hash = (pw) => bcrypt.hash(String(pw), 10);
const check = (pw, h) => bcrypt.compare(String(pw), String(h || '').replace(/^\$2y\$/, '$2a$'));
const slowDown = () => new Promise((r) => setTimeout(r, 600)); // blunts password guessing

// ---------------------------------------------------------------- sessions
function startSession(ctx, cookie, sub) {
  const token = signToken({ sub, exp: Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400 });
  ctx.cookies.push(cookieHeader(ctx.req, cookie, token, SESSION_DAYS * 86400));
}
function endSession(ctx, cookie) {
  ctx.cookies.push(cookieHeader(ctx.req, cookie, '', 0));
}
// Loads the signed-in staff member fresh from the database on every request,
// so a deactivated account or suspended business is locked out immediately.
async function loadUser(ctx) {
  const payload = verifyToken(parseCookies(ctx.req.headers.cookie)[TENANT_COOKIE]);
  if (!payload) return null;
  const u = await Users.findSessionUser(payload.sub);
  if (!u || !u.active || u.tenant_status !== 'active') return null;
  return { id: String(u.id), tenantId: String(u.tenant_id), username: u.username, name: u.display_name, role: u.role, timezone: u.timezone };
}
const publicUser = (u) => ({ id: u.id, tenantId: u.tenantId, username: u.username, name: u.name, role: u.role });
function requireRole(ctx, role) {
  if (!ctx.user) fail('Unauthorized', 401);
  if ((ROLE_RANK[ctx.user.role] || 0) < ROLE_RANK[role]) fail('You do not have permission to do that', 403);
}
async function sessionPayload(user) {
  if (!user) return { user: null };
  const [settings, lists] = await Promise.all([Settings.get(user.tenantId), Lists.everything(user.tenantId)]);
  return { user: publicUser(user), settings, lists };
}

// ---------------------------------------------------------------- endpoints
const routes = {
  auth: {
    GET: async (ctx) => sessionPayload(ctx.user),
    POST: async (ctx) => {
      const b = ctx.body;
      const action = b.action || 'login';
      if (action === 'login') {
        const username = str(b.username, 64);
        const u = username && b.password ? await Users.findByUsername(username) : null;
        if (!u || !(await check(b.password, u.password_hash)) || !u.active || u.tenant_status !== 'active') {
          await slowDown();
          fail('Incorrect username or password', 401);
        }
        startSession(ctx, TENANT_COOKIE, u.id);
        await Users.touchLogin(u.id);
        return sessionPayload({ id: String(u.id), tenantId: String(u.tenant_id), username: u.username, name: u.display_name, role: u.role, timezone: u.timezone });
      }
      if (action === 'register') {
        const businessName = str(b.businessName, 255);
        const username = str(b.username, 64);
        const password = String(b.password || '');
        if (!businessName || !username || password.length < 8) fail('Business name, username and a password of at least 8 characters are required');
        if (!Users.USERNAME_RE.test(username)) fail('Username must be 3-64 characters: letters, numbers and . _ - @ + (no spaces)');
        if (await Users.findByUsername(username)) fail(`The username '${username}' is already taken`, 409);
        const passwordHash = await hash(password);
        const userId = await tx(async (run) => {
          const tenantId = await Tenants.create({ name: businessName, currency: b.currency, timezone: b.timezone }, run);
          return Users.create(tenantId, { username, passwordHash, displayName: str(b.displayName, 255) || username, role: 'admin' }, run);
        });
        startSession(ctx, TENANT_COOKIE, userId);
        ctx.status = 201;
        const u = await Users.findSessionUser(userId);
        return sessionPayload({ id: String(u.id), tenantId: String(u.tenant_id), username: u.username, name: u.display_name, role: u.role, timezone: u.timezone });
      }
      if (action === 'logout') {
        endSession(ctx, TENANT_COOKIE);
        return { ok: true };
      }
      if (action === 'changePassword') {
        if (!ctx.user) fail('Unauthorized', 401);
        const u = await Users.findSessionUser(ctx.user.id);
        if (!(await check(b.currentPassword, u.password_hash))) fail('Your current password is incorrect');
        if (String(b.newPassword || '').length < 8) fail('New password must be at least 8 characters');
        await Users.update(ctx.user.tenantId, ctx.user.id, { password: b.newPassword }, hash);
        return { ok: true };
      }
      fail('Unknown action');
    },
  },

  products: {
    GET: async (ctx) => Products.all(ctx.t),
    POST: async (ctx) => {
      requireRole(ctx, 'manager');
      const b = ctx.body;
      if (ctx.query.action === 'adjust') {
        const p = await Products.find(ctx.t, b.id);
        if (!p) fail('Product not found', 404);
        // "count" = physical stock count (absolute); "delta" = add/remove.
        const delta = b.count !== undefined && b.count !== '' ? Number(b.count) - p.stock : Number(b.delta) || 0;
        if (!delta) return p;
        await tx((run) => Stock.adjust(run, ctx.t, p.id, delta, b.reason || 'adjustment', b.note || '', '', ctx.user.name, ctx.tz));
        return Products.find(ctx.t, p.id);
      }
      if (!str(b.name)) fail('Product name is required');
      await validateProduct(ctx.t, b);
      ctx.status = 201;
      return Products.create(ctx.t, b, ctx.user.name, ctx.tz);
    },
    PUT: async (ctx) => {
      requireRole(ctx, 'manager');
      await validateProduct(ctx.t, ctx.body, ctx.query.id);
      return (await Products.update(ctx.t, ctx.query.id, ctx.body)) || fail('Product not found', 404);
    },
    DELETE: async (ctx) => {
      requireRole(ctx, 'manager');
      await Products.remove(ctx.t, ctx.query.id);
      return { ok: true };
    },
  },

  stock: {
    GET: async (ctx) => {
      requireRole(ctx, 'manager');
      return Stock.movements(ctx.t, { productId: ctx.query.productId, reason: ctx.query.reason, limit: ctx.query.limit || 150 });
    },
  },

  sales: {
    GET: async (ctx) => {
      const qy = ctx.query;
      if (qy.id) return (await Sales.find(ctx.t, qy.id)) || fail('Sale not found', 404);
      return Sales.search(ctx.t, {
        from: validDate(qy.from) ? qy.from : null,
        to: validDate(qy.to) ? qy.to : null,
        q: str(qy.q, 100),
        status: ['paid', 'refunded'].includes(qy.status) ? qy.status : null,
        paymentMethod: str(qy.paymentMethod, 64),
        customerId: qy.customerId,
        limit: qy.limit,
        offset: qy.offset,
      });
    },
    POST: async (ctx) => {
      if (!Array.isArray(ctx.body.items) || !ctx.body.items.length) fail('The bill has no items');
      ctx.status = 201;
      return Sales.create(ctx.t, ctx.body, ctx.user, ctx.tz);
    },
    PUT: async (ctx) => {
      requireRole(ctx, 'manager');
      if (ctx.query.action !== 'refund') fail('Unknown action');
      return Sales.refund(ctx.t, ctx.query.id, str(ctx.body.reason, 255), ctx.user, ctx.tz);
    },
  },

  customers: {
    GET: async (ctx) => (ctx.query.id ? (await Customers.find(ctx.t, ctx.query.id)) || fail('Customer not found', 404) : Customers.all(ctx.t, str(ctx.query.q, 100))),
    POST: async (ctx) => {
      await validateCustomer(ctx.t, ctx.body);
      ctx.status = 201;
      return Customers.create(ctx.t, ctx.body);
    },
    PUT: async (ctx) => {
      await validateCustomer(ctx.t, ctx.body, ctx.query.id);
      return (await Customers.update(ctx.t, ctx.query.id, ctx.body)) || fail('Customer not found', 404);
    },
    DELETE: async (ctx) => {
      requireRole(ctx, 'manager');
      await Customers.remove(ctx.t, ctx.query.id);
      return { ok: true };
    },
  },

  lists: {
    GET: async (ctx) => Lists.all(ctx.t, listName(ctx)),
    POST: async (ctx) => {
      requireRole(ctx, 'admin');
      const list = listName(ctx);
      const p = { ...ctx.body };
      const name = str(p.name, 255);
      if (!name) fail('Name is required');
      if (list === 'categories') {
        p.label = str(p.label, 255) || name;
        p.name = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'category';
      }
      if (await Lists.exists(ctx.t, list, p.name)) fail(`"${name}" already exists`, 409);
      ctx.status = 201;
      return Lists.create(ctx.t, list, p);
    },
    PUT: async (ctx) => {
      requireRole(ctx, 'admin');
      const list = listName(ctx);
      const p = { ...ctx.body };
      if (list === 'categories') delete p.name; // products reference the slug
      else if (p.name !== undefined && (await Lists.exists(ctx.t, list, str(p.name, 255), ctx.query.id))) fail(`"${str(p.name)}" already exists`, 409);
      return (await Lists.update(ctx.t, list, ctx.query.id, p)) || fail('Item not found', 404);
    },
    DELETE: async (ctx) => {
      requireRole(ctx, 'admin');
      await Lists.remove(ctx.t, listName(ctx), ctx.query.id);
      return { ok: true };
    },
  },

  settings: {
    GET: async (ctx) => Settings.get(ctx.t),
    PUT: async (ctx) => {
      requireRole(ctx, 'admin');
      return Settings.update(ctx.t, ctx.body);
    },
  },

  users: {
    GET: async (ctx) => {
      requireRole(ctx, 'admin');
      return Users.list(ctx.t);
    },
    POST: async (ctx) => {
      requireRole(ctx, 'admin');
      const b = ctx.body;
      const username = str(b.username, 64);
      if (!Users.USERNAME_RE.test(username)) fail('Username must be 3-64 characters: letters, numbers and . _ - @ + (no spaces)');
      if (String(b.password || '').length < 6) fail('Password must be at least 6 characters');
      if (await Users.findByUsername(username)) fail(`The username "${username}" is already taken`, 409);
      const newId = await Users.create(ctx.t, { username, passwordHash: await hash(b.password), displayName: str(b.displayName, 255) || username, role: b.role || 'cashier' });
      ctx.status = 201;
      return Users.find(ctx.t, newId);
    },
    PUT: async (ctx) => {
      requireRole(ctx, 'admin');
      const b = ctx.body;
      const target = await Users.find(ctx.t, ctx.query.id);
      if (!target) fail('User not found', 404);
      if (b.password && String(b.password).length < 6) fail('Password must be at least 6 characters');
      if (String(ctx.query.id) === ctx.user.id && 'active' in b && !bool(b.active)) fail('You cannot deactivate your own account');
      const losingAdmin = target.role === 'admin' && target.active && ((b.role && b.role !== 'admin') || ('active' in b && !bool(b.active)));
      if (losingAdmin && (await Users.activeAdmins(ctx.t)) <= 1) fail('Keep at least one active admin account');
      return Users.update(ctx.t, ctx.query.id, b, hash);
    },
  },

  orders: {
    GET: async (ctx) => OpenOrders.all(ctx.t),
    PUT: async (ctx) => {
      const key = String(ctx.query.key || '');
      if (!/^(table|hold):.{1,90}$/u.test(key)) fail('Invalid order key');
      return OpenOrders.save(ctx.t, key, ctx.body.label || '', ctx.body.data || {}, ctx.user.name);
    },
    DELETE: async (ctx) => {
      await OpenOrders.remove(ctx.t, String(ctx.query.key || ''));
      return { ok: true };
    },
  },

  reports: {
    GET: async (ctx) => {
      const today = todayIn(ctx.tz);
      let from = validDate(ctx.query.from) ? ctx.query.from : today;
      let to = validDate(ctx.query.to) ? ctx.query.to : from;
      if (from > to) [from, to] = [to, from];
      // Cashiers may only see today's figures (for their end-of-day close).
      if ((ROLE_RANK[ctx.user.role] || 0) < ROLE_RANK.manager && (from !== today || to !== today)) fail('You do not have permission to view past reports', 403);
      const report = await Reports.summary(ctx.t, from, to);
      if (ctx.query.lowStock) report.lowStock = await Reports.lowStock(ctx.t, 8);
      report.today = today;
      return report;
    },
  },

  // ---------------- operator console (separate session) ----------------
  'admin-auth': {
    GET: async (ctx) => ({ admin: ctx.admin, needsSetup: !(await Admins.exists()) }),
    POST: async (ctx) => {
      const b = ctx.body;
      const action = b.action || 'login';
      if (action === 'setup') {
        if (await Admins.exists()) fail('Setup has already been completed', 403);
        const username = str(b.username, 64);
        if (!username || String(b.password || '').length < 8) fail('Username and a password of at least 8 characters are required');
        const adminId = await Admins.create({ username, passwordHash: await hash(b.password), displayName: str(b.displayName, 255) || username });
        startSession(ctx, ADMIN_COOKIE, adminId);
        return { admin: { id: String(adminId), username, name: str(b.displayName, 255) || username } };
      }
      if (action === 'login') {
        const a = b.username && b.password ? await Admins.findByUsername(str(b.username, 64)) : null;
        if (!a || !(await check(b.password, a.password_hash))) {
          await slowDown();
          fail('Invalid username or password', 401);
        }
        startSession(ctx, ADMIN_COOKIE, a.id);
        await Admins.touchLogin(a.id);
        return { admin: { id: String(a.id), username: a.username, name: a.display_name } };
      }
      if (action === 'logout') {
        endSession(ctx, ADMIN_COOKIE);
        return { ok: true };
      }
      fail('Unknown action');
    },
  },
  'admin-tenants': {
    GET: async () => Tenants.allWithUsers(),
    POST: async (ctx) => {
      const b = ctx.body;
      const name = str(b.name, 255);
      const username = str(b.username, 64);
      if (!name || !username || String(b.password || '').length < 8) fail('Business name, username, and a password of at least 8 characters are required');
      if (!Users.USERNAME_RE.test(username)) fail('Username must be 3-64 characters: letters, numbers and . _ - @ + (no spaces)');
      if (await Users.findByUsername(username)) fail(`Username '${username}' is already taken`, 409);
      const passwordHash = await hash(b.password);
      const tenantId = await tx(async (run) => {
        const t = await Tenants.create(b, run);
        await Users.create(t, { username, passwordHash, displayName: str(b.displayName, 255) || username, role: 'admin' }, run);
        return t;
      });
      ctx.status = 201;
      return Tenants.findById(tenantId);
    },
    PUT: async (ctx) => {
      const status = ctx.body.status;
      if (!ctx.query.id || !['active', 'suspended'].includes(status)) fail('id and a valid status (active|suspended) are required');
      if (!(await Tenants.findById(ctx.query.id))) fail('tenant not found', 404);
      await Tenants.setStatus(ctx.query.id, status);
      return Tenants.findById(ctx.query.id);
    },
  },
};

function listName(ctx) {
  const name = ctx.query.list;
  if (!Lists.known(name)) fail('Unknown or missing list name');
  return name;
}
async function validateProduct(tenantId, p, exceptId = 0) {
  if ('name' in p && !str(p.name)) fail('Product name is required');
  if ('price' in p && (isNaN(Number(p.price)) || Number(p.price) < 0)) fail('Price must be zero or more');
  if (str(p.sku) && (await Products.skuExists(tenantId, str(p.sku, 64), exceptId))) fail(`Another product already uses SKU "${str(p.sku)}"`, 409);
}
async function validateCustomer(tenantId, p, exceptId = null) {
  if (!str(p.name)) fail('Customer name is required');
  const phone = Customers.cleanPhone(p.phone);
  if (phone) {
    const existing = await Customers.findByPhone(tenantId, phone);
    if (existing && existing.id !== String(exceptId)) fail(`${existing.name} already uses this phone number`, 409);
  }
}

// ---------------------------------------------------------------- dispatcher
async function handle(req, res, endpoint) {
  const url = new URL(req.url, 'http://localhost');
  const query = Object.fromEntries(url.searchParams);
  delete query.endpoint;
  const ctx = { req, res, query, body: {}, cookies: [], status: 200, user: null, admin: null };
  try {
    const route = routes[endpoint];
    if (!route) fail('Not found', 404);
    if (req.method === 'OPTIONS') return send(res, 204, {});
    const handler = route[req.method];
    if (!handler) fail('Method not allowed', 405);
    ctx.body = await readBody(req);

    if (endpoint.startsWith('admin-')) {
      const payload = verifyToken(parseCookies(req.headers.cookie)[ADMIN_COOKIE]);
      const a = payload ? await Admins.find(payload.sub) : null;
      ctx.admin = a ? { id: String(a.id), username: a.username, name: a.display_name } : null;
      if (endpoint !== 'admin-auth' && !ctx.admin) fail('Unauthorized', 401);
    } else {
      ctx.user = await loadUser(ctx);
      if (endpoint !== 'auth' && !ctx.user) fail('Unauthorized', 401);
      if (ctx.user) {
        ctx.t = Number(ctx.user.tenantId);
        ctx.tz = ctx.user.timezone || 'UTC';
      }
    }

    const data = await handler(ctx);
    send(res, ctx.status, data, ctx.cookies.length ? { 'Set-Cookie': ctx.cookies } : {});
  } catch (e) {
    let status = 500;
    let message = 'Something went wrong on the server. Please try again.';
    if (e instanceof HttpError) {
      status = e.status;
      message = e.message;
    } else if (e && e.code === 'NO_DATABASE') {
      status = 503;
      message = e.message;
    } else if (e && e.code === '23505') {
      status = 409;
      message = 'That value already exists.';
    } else if (e && /ECONNREFUSED|ENOTFOUND|ETIMEDOUT|password authentication failed/i.test(String(e.message))) {
      message = 'Cannot reach the database. Check DATABASE_URL.';
      console.error('[simplepos]', e);
    } else {
      console.error('[simplepos]', e);
    }
    send(res, status, { error: message }, ctx.cookies.length ? { 'Set-Cookie': ctx.cookies } : {});
  }
}

module.exports = { handle, routes };
