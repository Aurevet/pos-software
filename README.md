# simplepos

A complete point-of-sale system for cafés, restaurants and retail shops. It runs in the browser on any PC, tablet or laptop, and needs only PHP and MySQL/MariaDB.

## What it does

**Billing**
- Fast product grid with category filters and instant search.
- Barcode scanners work anywhere on the screen, with no setup.
- Four order types: counter, dine-in, takeaway and delivery.
- A live floor plan with running table tabs, saved on the server so any till can open or settle them.
- Hold a bill and recall it later.
- Line edits (quantity, price, discount, notes), bill discounts (percent or amount) and order notes.
- Payment by cash, card, UPI or any custom method. Split payments, quick-cash buttons, an on-screen keypad and automatic change.
- Thermal receipts (58 mm or 80 mm) or A4, with an optional automatic print after payment.
- Full keyboard workflow: `F1`–`F9`, `/` for search, `Ctrl K` for the command palette.

**Running the business**
- **Dashboard:** today's revenue against yesterday, 14-day trend, busy hours, payment mix, top sellers, low stock and the latest bills.
- **Sales history:** filters, receipt reprints, full refunds (stock and loyalty points are reversed automatically) and CSV export.
- **Products:** tax rates, cost and margin, SKU and barcode, stock tracking that can be switched off for made-to-order items, and CSV import and export.
- **Inventory:** stock value, low-stock and out-of-stock alerts, receive, remove and count stock, and a complete history of every stock movement.
- **Customers:** phone lookup at the till, visit history, lifetime spend and loyalty points.
- **Reports:** any date range. Revenue, profit, discounts, tax by rate (for filing), categories, products, order types, staff performance, and a printable day-end (Z) report.
- **Staff accounts with roles:**
  - **Owner (admin):** everything, including settings and staff.
  - **Manager:** catalogue, stock, reports and refunds.
  - **Cashier:** billing, sales and customers only.
  - Roles are enforced on the server.
- **Settings:** business details, currency, number format, time zone, tax-inclusive or tax-exclusive prices, rounding, invoice prefix, receipt layout, tables, categories, payment methods and units.
- Light and dark themes. The layout adapts down to tablet and phone widths.

**Multi-business (SaaS)**
- One installation can serve many businesses. Every record is isolated by business on the server.
- Businesses can sign up themselves, or the operator can create them from the console at `/admin`.

## Quick start (Windows)

1. Install PHP 8.1+ and MariaDB (or MySQL):
   ```
   winget install PHP.PHP.8.3
   winget install MariaDB.Server
   ```
   XAMPP or Laragon work too.
2. Enable the MySQL driver. In PHP's folder, copy `php.ini-development` to `php.ini`, then remove the `;` in front of `extension_dir = "ext"`, `extension=pdo_mysql` and `extension=mbstring`. XAMPP and Laragon have these on already.
3. Create the database, with optional demo data:
   ```
   mysql -u root < server/php/database/schema.sql
   php server/php/scripts/seed_demo.php
   ```
4. Double-click **`start-windows.bat`**. It starts the database if needed, serves the app at <http://localhost:8080> and opens your browser.

Demo logins (created by `seed_demo.php`):

| Role    | Username  | Password     |
|---------|-----------|--------------|
| Owner   | `owner`   | `owner123`   |
| Manager | `manager` | `manager123` |
| Cashier | `cashier` | `cashier123` |

Without demo data, open <http://localhost:8080/register.html> and create your business.

**Manual start (any OS):**
- From the project root, run `php -S localhost:8080`.
- Make sure MySQL/MariaDB is running.

## Deploying for a customer

- **Hosting:** use any PHP host with MySQL (Apache or Nginx with PHP-FPM). Upload the whole folder; the app and API are served from the same origin, so nothing else needs configuring.
- **Database credentials:** create `server/php/config.local.php`. It is gitignored and uses the same array shape as `config.php`.
- **HTTPS:** use HTTPS in production. Session cookies are automatically marked `Secure` over HTTPS.
- **Apache:** the included `.htaccess` files expose only `server/php/api/`. **On Nginx,** deny `server/php/` except `server/php/api/`.
- **Operator account:** open `/admin/login.html` once to create it, then add businesses there or let them self-register.
- **Before going live:** change or remove the demo accounts. The demo-login hints on the sign-in page only appear on `localhost`.

## Project layout

```
index.html, pos-billing.html, …   page shells (one per screen)
assets/css/app.css                design system (tokens, components, POS layout)
assets/js/core.js                 API client, app shell, formatting, modals, charts, receipts, bill maths
assets/js/pages/*.js              one script per screen
admin/                            operator console (separate login)
server/php/api/*.php              JSON endpoints
server/php/models/                database access (PDO, every query scoped by tenant)
server/php/lib/                   auth, bill calculator, request/response helpers
server/php/database/schema.sql    full schema
server/php/scripts/               CLI: create_tenant.php, seed_demo.php
```

See `server/php/README.md` for the API reference.
