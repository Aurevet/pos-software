# simplepos

A complete point-of-sale system for cafés, restaurants and retail shops. It runs in the browser on any PC, tablet or laptop, and deploys to **Vercel** with a **Neon Postgres** database. Both have free tiers.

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
- Businesses can sign up themselves at `/register.html`, or the operator can create them from the console at `/admin`.

## Deploy on Vercel + Neon

1. **Import the repo.** Push this repo to GitHub, then import it in Vercel (**Add New → Project**). The default settings work: framework "Other", no build command.
2. **Add the database.** In the Vercel project, open **Storage → Create Database → Neon (Postgres)**, then connect it to the project. This sets `DATABASE_URL` automatically.
   - Pick the region closest to your Vercel functions. The default is Washington, D.C. (`iad1`), so choose AWS **US East (N. Virginia)**.
3. **Redeploy.** Go to **Deployments → ⋯ → Redeploy**. Tables are created automatically on the first request.
4. **Start using it.**
   - **Your own business:** open `/register.html` and create it.
   - **Operator account:** open `/admin/login.html` once to create it.
   - **Demo data:** run `npm run db:seed` locally with the same `DATABASE_URL` (see below).

## Run locally

- **Easiest:** double-click **`start-windows.bat`**.
- **Any OS:** run:
  ```
  npm install
  npm run db:seed       # optional: demo café with 30 days of sales
  npm run dev           # http://127.0.0.1:8080
  ```
- **Which database:** without a `DATABASE_URL` the app uses an embedded Postgres in `.data/`, with nothing to install. To use your Neon database instead, copy `.env.example` to `.env` and paste the connection string.

Demo logins (created by `npm run db:seed`):

| Role    | Username  | Password     |
|---------|-----------|--------------|
| Owner   | `owner`   | `owner123`   |
| Manager | `manager` | `manager123` |
| Cashier | `cashier` | `cashier123` |

- **Smaller seed:** `npm run db:seed -- --days 7` seeds a week.
- **Start over:** `npm run db:seed -- --reset` wipes everything first. It asks for confirmation.

## How it's built

```
index.html, pos-billing.html, …   page shells (one per screen)
assets/css/app.css                design system (tokens, components, POS layout)
assets/js/core.js                 API client, app shell, formatting, modals, charts, receipts, bill maths
assets/js/pages/*.js              one script per screen
admin/                            operator console (separate login)
api/[endpoint].js                 Vercel serverless function: /api/<endpoint>
api/_backend/                     the API: router, models, sales/reports, bill calculator, schema
dev-server.js                     local server (static files + the same API)
scripts/                          db:setup, db:seed
```

- **Sessions:** HMAC-signed, HttpOnly cookies. The user is re-checked against the database on every request, so a disabled account or suspended business is locked out immediately.
- **Data security:**
  - Every query on business data is scoped by the business ID from the session, never by anything the browser sends.
  - Sale totals are recomputed on the server; the browser's totals are ignored.
  - Invoice numbers come from a per-business counter inside the sale's transaction.
  - Every stock change is recorded in the movement history.
- **Time zone:** timestamps are stored in each business's own time zone, so "today" in reports matches the shop's clock.

### API

Every endpoint lives at `/api/<endpoint>` and returns JSON. Errors look like `{"error": "…"}` with a 4xx/5xx status.

| Endpoint | Methods | Role |
|---|---|---|
| `auth` | GET (session) · POST `login`, `register`, `logout`, `changePassword` | public |
| `products` | GET / POST, PUT, DELETE, `POST ?action=adjust` | all / manager |
| `stock` | GET movement history | manager |
| `sales` | GET (search, `?id=`) · POST (checkout) / `PUT ?id=&action=refund` | all / manager |
| `customers` | GET, POST, PUT / DELETE | all / manager |
| `orders` | GET, PUT `?key=table:T1`, DELETE (held bills and table tabs) | all |
| `reports` | GET `from`, `to`, `lowStock=1` | manager (cashier: today only) |
| `lists` | GET / POST, PUT, DELETE `?list=categories\|tables\|paymentMethods\|units` | all / admin |
| `settings` | GET / PUT | all / admin |
| `users` | GET, POST, PUT (staff accounts) | admin |
| `admin-auth`, `admin-tenants` | operator console | operator |
