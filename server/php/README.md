# simplepos backend (PHP + MySQL)

This is a JSON API used by the frontend in `../../assets/js`. It needs PHP 8.1+ with `pdo_mysql` and `mbstring`, and MySQL 8 or MariaDB 10.5+.

## Setup

```bash
mysql -u root < database/schema.sql      # creates the `simplepos` database (drops it first!)
php scripts/seed_demo.php                # optional: demo café + 30 days of sales
```

- **Credentials:** the defaults in `config.php` are `root`, no password, `127.0.0.1:3306`. For a real deployment, put your own in `config.local.php` (gitignored).
- **CORS:** only needed when the frontend is served from a different origin than the API. Add that origin to `allowed_origins`.

### CLI provisioning

```bash
# new business + owner login
php scripts/create_tenant.php --name "Acme Retail" --currency INR --timezone Asia/Kolkata --username acme --password "S0meStrongPass!"
# extra login for an existing business (role: admin | manager | cashier)
php scripts/create_tenant.php --existing-tenant-id 1 --username till2 --password secret123 --role cashier
```

Scripts refuse to run over HTTP.

## Security model

- **Tenant isolation:**
  - Every tenant-owned row carries a `tenant_id`.
  - Every query is scoped by `Auth::tenantId()`, which comes only from the server-side session and is never taken from the client.
- **Roles:** `cashier < manager < admin`. Each endpoint checks `Auth::requireRole()`.
- **Totals and numbering:**
  - Sale totals are recomputed on the server by `lib/BillCalculator.php`; the client's totals are ignored.
  - Invoice numbers come from a per-tenant counter, locked inside the sale transaction.
  - Stock changes always go through `StockModel::adjust`, so `stock_movements` is a complete ledger.
- **Two auth domains:** the operator console (`admin-*.php`) uses its own session cookie (`AdminAuth`), separate from tenant logins.
- **Timestamps:** written in the tenant's time zone, so "today" in reports matches the shop's clock.

## Endpoints

All endpoints live under `api/` and return JSON. Errors look like `{"error": "message"}` with a 4xx/5xx status.

| Endpoint | Methods | Role | Notes |
|---|---|---|---|
| `auth.php` | GET, POST | public | GET returns `{user, settings, lists}` or `{user:null}`. POST `action`: `login`, `register` (new business + owner), `logout`, `changePassword` |
| `products.php` | GET / POST, PUT, DELETE | all / manager | `POST ?action=adjust {id, delta \| count, reason, note}` adjusts stock |
| `stock.php` | GET | manager | Stock movement history (`productId`, `reason`, `limit`) |
| `sales.php` | GET, POST / PUT | all / manager | GET filters: `from`, `to`, `q`, `status`, `paymentMethod`, `customerId`, `limit`, `offset`; `?id=` for one sale. POST creates a sale. `PUT ?id=&action=refund {reason}` |
| `customers.php` | GET, POST, PUT / DELETE | all / manager | `?q=` search |
| `orders.php` | GET, PUT, DELETE | all | Open orders (held bills, table tabs). `PUT ?key=table:T1 {label, data}` |
| `reports.php` | GET | manager (cashier: today only) | `from`, `to`, `lowStock=1` |
| `lists.php` | GET / POST, PUT, DELETE | all / admin | `?list=categories\|tables\|paymentMethods\|units` |
| `settings.php` | GET / PUT | all / admin | See `SettingsModel::DEFAULTS` for keys |
| `users.php` | GET, POST, PUT | admin | Staff accounts. Always keeps at least one active admin |
| `admin-auth.php` | GET, POST | operator | `setup` (first operator only), `login`, `logout` |
| `admin-tenants.php` | GET, POST, PUT | operator | List / create businesses, `PUT ?id= {status}` |

### Creating a sale

```json
POST api/sales.php
{
  "items": [{ "productId": "2", "quantity": 2, "price": 180, "discount": 0, "note": "less sugar" }],
  "billDiscount": { "type": "percent", "value": 10 },
  "customerId": "5",
  "orderType": "dine-in",
  "tableName": "T2",
  "payments": [{ "method": "Cash", "amount": 200 }, { "method": "UPI", "amount": 150 }],
  "openOrderKey": "table:T2"
}
```

- **Payments:** they must cover the total. Only cash may exceed it; the change is netted off the cash line, so the per-method report totals equal money actually kept.
- **Customer by phone:** instead of `customerId`, `customer: {name, phone}` finds or creates the customer by phone.
- **Open orders:** `openOrderKey` closes that held bill or table tab in the same transaction.
