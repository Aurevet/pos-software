# simplepos backend (PHP + MySQL)

A multi-tenant PHP API backed by a real MySQL/MariaDB database. Every
business ("tenant") using this deployment gets its own login and only ever
sees its own products, sales, and customizable lists (categories, tables,
payment methods, units) — enforced server-side by a `tenant_id` on every
row, never trusted from the client. Data is shared across devices/staff for
the same tenant, and survives clearing browser data.

The backend is **required** — there is no public signup, and the frontend
can no longer log anyone in without it (see "Provisioning a tenant" below).
The frontend still caches data in localStorage for snappy page loads, but
that cache is wiped on every login/logout so one tenant's data can never
surface in another tenant's session on a shared browser.

## 1. Install a local server stack

You need PHP with the `pdo_mysql` extension, plus a MySQL/MariaDB server.
The easiest way to get both on Windows is a bundled stack — pick one:

- **XAMPP** — https://www.apachefriends.org/ (Apache + MySQL/MariaDB + PHP + phpMyAdmin)
- **Laragon** — https://laragon.org/ (lighter alternative, same idea)

Install it, then start **MySQL** (and Apache, if you want phpMyAdmin) from
its control panel.

If you already have PHP and MySQL installed some other way, that's fine too
— just make sure the `pdo_mysql` PHP extension is enabled (in XAMPP/Laragon
it's on by default).

## 2. Create the database

Open **phpMyAdmin** (usually `http://localhost/phpmyadmin`), then:

1. Click **Import**.
2. Choose the file `server/php/database/schema.sql` from this project.
3. Click **Go**.

This creates the `simplepos` database, a `tenants` and `users` table, and
the tenant-scoped `products`/`sales`/`sale_items`/`custom_lists` tables. It
also seeds one "Demo Store" tenant (id `1`) with the same starter catalog
(24 products, categories, tables, payment methods, units, and 2 sample
sales) the app has always shipped with — so connecting the backend won't
change what you see, once you've provisioned a login for it (step 3.5).

Prefer the command line instead?

```bash
mysql -u root -p < server/php/database/schema.sql
```

(XAMPP's default `root` user has no password — just press Enter, or drop
`-p`.)

**Re-running this on an existing database will error** on the `CREATE
TABLE`/duplicate seed rows — this project has no migration tooling, so
schema changes mean dropping and reimporting: `DROP DATABASE simplepos;`
first if you want to start fresh (fine pre-launch; **do not** do this once
real customer data exists).

## 3. Configure credentials

The defaults in `server/php/config.php` (`root` / no password /
`127.0.0.1:3306`, matching a stock XAMPP/Laragon install, plus
`http://localhost:8080` as the allowed frontend origin) work for local dev
as-is. For a real deployment, don't edit `config.php` directly — create
`server/php/config.local.php` (gitignored, never committed) returning the
same array shape with your real DB credentials and the origin(s) your
frontend is actually served from; it's picked up automatically if present.

## 3.5. Provision a login

There's no public signup page — every tenant login is created manually by
the operator (you), either through the **admin panel** (recommended) or a
CLI script.

**Admin panel** — open `http://localhost:8080/admin/login.html` (once the
servers below are running). The first time you open it, there's no admin
account yet, so it shows a one-time "Create your admin account" form
instead of a login form — that form disables itself forever once the first
admin account exists. After that, sign in and use **Create tenant** to
provision a new customer's business name + region + first login
(username/password) in one form; the tenant list below it shows every
customer and lets you suspend/reactivate one without deleting its data.

**CLI script** (useful for scripting/automation, or to attach a login to
the seeded demo tenant for local dev): `server/php/scripts/create_tenant.php`.

```bash
php scripts/create_tenant.php --existing-tenant-id 1 --username admin --password admin123 --display-name "Admin User"
```

or, to create a brand new tenant + its first user in one step:

```bash
php scripts/create_tenant.php --name "Acme Retail" --region "US" --username acme_admin --password "S0meStrongPass!" --display-name "Acme Admin"
```

Either way, hand the username/password to the customer over a secure
channel — nothing is logged or emailed automatically. Usernames must be
globally unique (the tenant login form has no tenant-selector step); both
the admin panel and the CLI refuse a duplicate.

## 4. Run the API

From the `server/php` folder:

```bash
php -S localhost:8000
```

Then serve the frontend itself over HTTP too (not `file://` — session
cookies need a real origin), e.g. from the project root:

```bash
php -S localhost:8080
```

First, go to `http://localhost:8080/admin/login.html` and create your
operator admin account, then use it to provision a tenant (step 3.5).
Tenants then sign in at `http://localhost:8080/login.html` with the
username/password you gave them — the login talks to
`http://localhost:8000/api` (see `API_BASE` in `scripts.js`), which sets a
session cookie scoped to that tenant. Every subsequent request is scoped to
whichever tenant is logged in. The admin panel uses a completely separate
session/cookie (see `lib/AdminAuth.php`), so being logged into one doesn't
affect the other.

## How it's built

- `bootstrap.php` — request setup, origin-allowlisted CORS headers, and
  routing to one of two completely separate auth domains based on which
  endpoint was hit: `admin-auth.php`/`admin-tenants.php` boot `AdminAuth`
  (the operator's admin-panel session), everything else boots `Auth` (a
  tenant's session) and enforces login except for `auth.php` itself. Also a
  JSON error handler (so a DB connection problem shows up as a clean error
  instead of a raw PHP error page).
- `lib/Database.php` — a single shared PDO connection (MySQL).
- `lib/Request.php`, `lib/Response.php` — thin request/response helpers.
- `lib/Auth.php` — tenant session auth: login/logout, password verification,
  and `Auth::tenantId()`, which every model call is scoped by.
- `lib/AdminAuth.php` — the operator's admin-panel session auth, under a
  different cookie name than `Auth` so the two can never be confused.
- `models/ProductModel.php`, `models/SaleModel.php`, `models/ListModel.php`,
  `models/UserModel.php` — one class per table, plain PDO prepared
  statements (no ORM). Every query on the first three is scoped by
  `tenant_id`, always taken from the server-side session, never from the
  client.
- `models/TenantModel.php`, `models/PlatformAdminModel.php` — tenant
  CRUD/listing and operator-admin accounts, used only by the admin panel.
- `controllers/` — one controller per resource, translating HTTP verbs into
  model calls.
- `database/schema.sql` — table definitions + seed data (`platform_admins`,
  `tenants`, `users`, plus a tenant-scoped `products`/`sales`/`sale_items`/
  `custom_lists`). Re-running it on an existing database will error on the
  `CREATE TABLE`/duplicate seed rows — drop the `simplepos` database first
  if you want to start fresh.
- `scripts/create_tenant.php` — CLI provisioning alternative to the admin
  panel; not reachable over HTTP.
- `../admin/` (repo root) — the admin panel frontend: `login.html` (one-time
  setup + sign-in), `index.html` (tenant list/create/suspend), `admin.js`.
  Completely separate from `scripts.js`/the tenant app pages.

## API endpoints

Tenant-facing:
- `POST /api/auth.php` with `{"action":"login","username":...,"password":...}`
  — logs in, sets a session cookie. `{"action":"logout"}` — destroys it.
  `GET /api/auth.php` — returns the current session's user, or `null`.
- `GET/POST/PUT/DELETE /api/products.php` — products, scoped to the logged-in
  tenant
- `GET/POST /api/sales.php` — sales, scoped to the logged-in tenant (POST
  also decrements stock for the items sold)
- `GET/POST/PUT/DELETE /api/lists.php?list=NAME` — any customizable list,
  scoped to the logged-in tenant (`categories`, `tables`, `paymentMethods`,
  `units` are pre-seeded). To add a brand new customizable department: add
  its name to `ListModel::KNOWN_LISTS` here **and** to `LIST_DEFINITIONS` in
  `scripts.js`, then seed a few rows into `custom_lists` with that
  `list_name`.

Admin-panel-facing (separate session cookie, never mixes with the above):
- `POST /api/admin-auth.php` with `{"action":"setup",...}` — creates the
  first platform admin; `403` if one already exists. `{"action":"login",...}`
  / `{"action":"logout"}`. `GET /api/admin-auth.php` — `{admin, needsSetup}`.
- `GET /api/admin-tenants.php` — every tenant plus its users. `POST` — create
  a tenant + its first user in one call. `PUT ?id=X` with
  `{"status":"active"|"suspended"}` — suspend/reactivate a tenant.

All of the above except `auth.php`/`admin-auth.php` return
`401 {"error":"Unauthorized"}` with no valid session cookie.

## Known limitations

- The frontend's sync is "last write wins": on load it overwrites its local
  cache with whatever the backend returns for the logged-in tenant.
- This is a demo-grade backend (no migrations tooling beyond
  drop-and-reimport, no connection pooling) — suitable for a small number of
  tenants on a single server, not high-volume production traffic.
- Sessions are cookie-based and same-site; the frontend origin must be
  listed in `config.php`'s (or `config.local.php`'s) `allowed_origins`, and
  must be served over `http(s)://`, not opened via `file://`.
- No email/password-reset flow — a forgotten password today means the
  operator re-runs `create_tenant.php --existing-tenant-id` with the same
  username to set a new one (that will fail today since the username check
  rejects existing usernames — for now, reset a password by updating
  `password_hash` directly via SQL with a hash from `password_hash()`, or
  extend the CLI to support this).
