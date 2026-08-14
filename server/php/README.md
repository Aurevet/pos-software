# simplepos backend (PHP + MySQL)

A small PHP API backed by a real MySQL/MariaDB database. Products, sales, and
every customizable list (categories, tables, payment methods, units) live in
the database instead of the browser's localStorage — so the data is shared
across devices/staff hitting the same server, and survives clearing browser
data.

The frontend still works with **no backend running at all** — it falls back
to localStorage automatically. Connecting this backend is optional, but
gives you a real shared datastore.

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

This creates the `simplepos` database, its tables, and seeds it with the
same starter catalog (24 products, categories, tables, payment methods,
units, and 2 sample sales) that the app already ships with in the browser —
so connecting the backend won't change what you see.

Prefer the command line instead?

```bash
mysql -u root -p < server/php/database/schema.sql
```

(XAMPP's default `root` user has no password — just press Enter, or drop
`-p`.)

## 3. Configure credentials

Edit `server/php/config.php` if your MySQL username/password/port differ
from the defaults (`root` / no password / `127.0.0.1:3306`, which matches a
stock XAMPP/Laragon install).

## 4. Run the API

From the `server/php` folder:

```bash
php -S localhost:8000
```

Leave that running, then open the app in your browser as usual — it talks
to `http://localhost:8000/api` automatically (see `API_BASE` in
`scripts.js`) and will sync products/sales/lists with the database.

## How it's built

- `bootstrap.php` — request setup, CORS headers, and a JSON error handler
  (so a DB connection problem shows up as a clean error instead of a raw
  PHP error page).
- `lib/Database.php` — a single shared PDO connection (MySQL).
- `lib/Request.php`, `lib/Response.php` — thin request/response helpers.
- `models/ProductModel.php`, `models/SaleModel.php`, `models/ListModel.php`
  — one class per table, plain PDO prepared statements (no ORM).
- `controllers/` — one controller per resource, translating HTTP verbs into
  model calls.
- `database/schema.sql` — table definitions + seed data. Re-running it on
  an existing database will error on the `CREATE TABLE`/duplicate seed rows
  — drop the `simplepos` database first if you want to start fresh.

## API endpoints

- `GET/POST/PUT/DELETE /api/products.php` — products
- `GET/POST /api/sales.php` — sales (POST also decrements stock for the
  items sold)
- `GET/POST/PUT/DELETE /api/lists.php?list=NAME` — any customizable list
  (`categories`, `tables`, `paymentMethods`, `units` are pre-seeded).
  To add a brand new customizable department: add its name to
  `ListModel::KNOWN_LISTS` here **and** to `LIST_DEFINITIONS` in
  `scripts.js`, then seed a few rows into `custom_lists` with that
  `list_name`.

## Known limitations

- No authentication on the API itself — anyone who can reach
  `localhost:8000` can read/write data. Fine for local development; don't
  expose this directly to the internet as-is.
- The frontend's sync is "last write wins": on load it overwrites
  localStorage with whatever the backend returns. If you run the backend
  with an empty `sales` table, it will overwrite locally-recorded sales —
  make sure the database actually has the data you expect before pointing
  the app at it.
- This is a demo-grade backend (no migrations tooling, no connection
  pooling) — suitable for a single local server, not production traffic.
