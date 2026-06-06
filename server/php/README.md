Run a minimal PHP backend for development.

From the `server/php` folder run:

```bash
php -S localhost:8000
```

This backend is implemented as a small Coordinator-style PHP framework with:
- `bootstrap.php` for request setup and CORS handling
- `lib/Request.php`, `lib/Response.php`, `lib/FileStorage.php`
- `models/ProductModel.php`, `models/SaleModel.php`
- `controllers/ProductController.php`, `controllers/SalesController.php`

API endpoints:
- GET/POST/PUT/DELETE: /api/products.php
- GET/POST: /api/sales.php

The frontend will use these endpoints when the PHP server is available, while still falling back to localStorage if the backend cannot be reached.

Notes: This is a file-backed demo server, suitable for local development only.