-- simplepos database schema + seed data
-- Import with:  mysql -u root -p simplepos < schema.sql
-- (or via phpMyAdmin: create the "simplepos" database, then Import this file)

CREATE DATABASE IF NOT EXISTS simplepos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE simplepos;

-- ===== PRODUCTS =====
CREATE TABLE IF NOT EXISTS products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sku VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL,
  description TEXT NULL,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  cost DECIMAL(10,2) NOT NULL DEFAULT 0,
  stock INT NOT NULL DEFAULT 0,
  min_stock INT NOT NULL DEFAULT 0,
  tax DECIMAL(5,2) NOT NULL DEFAULT 0,
  barcode VARCHAR(64) NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'piece',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ===== SALES =====
CREATE TABLE IF NOT EXISTS sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  invoice_number VARCHAR(64) NOT NULL UNIQUE,
  customer VARCHAR(255) NOT NULL DEFAULT 'Walk-in Customer',
  sale_date VARCHAR(32) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0,
  tax DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  status VARCHAR(32) NOT NULL DEFAULT 'Paid',
  payment_method VARCHAR(64) NOT NULL DEFAULT 'Cash',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sale_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  sale_id INT NOT NULL,
  sku VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  price DECIMAL(10,2) NOT NULL DEFAULT 0,
  total DECIMAL(10,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ===== CUSTOM LISTS (categories, tables, payment methods, units, and any future
-- customizable department — see ListModel::KNOWN_LISTS in the PHP backend and
-- LIST_DEFINITIONS in scripts.js to add a new one) =====
-- Items are returned ordered by id, which matches insertion order — so the
-- seed rows below list each item in the order it should appear, and newly
-- added items (via the app) naturally sort after them.
CREATE TABLE IF NOT EXISTS custom_lists (
  id INT AUTO_INCREMENT PRIMARY KEY,
  list_name VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  label VARCHAR(255) NULL,
  type VARCHAR(64) NULL,
  UNIQUE KEY unique_list_item (list_name, name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ===== SEED DATA =====
-- Matches the default catalog the frontend already ships with (scripts.js),
-- so connecting the backend for the first time doesn't change what you see.

INSERT INTO products (sku, name, category, description, price, cost, stock, min_stock, tax, barcode, unit, active) VALUES
('FSH-001', 'Red T-Shirt', 'fashion', 'Classic red cotton t-shirt', 19.99, 8.00, 25, 5, 12, '1234567890001', 'piece', 1),
('FSH-002', 'Blue T-Shirt', 'fashion', 'Premium blue cotton t-shirt', 24.00, 10.00, 12, 5, 12, '1234567890002', 'piece', 1),
('FSH-003', 'Black Jeans', 'fashion', 'Slim fit black denim jeans', 54.99, 20.00, 18, 3, 12, '1234567890003', 'piece', 1),
('FSH-004', 'White Shirt', 'fashion', 'Formal white cotton shirt', 39.99, 15.00, 8, 2, 12, '1234567890004', 'piece', 1),
('FSH-005', 'Gray Hoodie', 'fashion', 'Warm gray cotton hoodie', 49.99, 18.00, 14, 3, 12, '1234567890005', 'piece', 1),
('FSH-014', 'Silver Watch', 'fashion', 'Elegant silver wristwatch', 210.00, 80.00, 5, 1, 12, '1234567890006', 'piece', 1),
('ELE-001', 'USB-C Cable', 'electronics', 'Fast charging USB-C cable 2m', 12.99, 3.00, 50, 10, 18, '1234567890007', 'piece', 1),
('ELE-072', 'Smart Scale', 'electronics', 'WiFi enabled smart weighing scale', 74.00, 28.00, 3, 2, 18, '1234567890008', 'piece', 1),
('ELE-113', 'Headphones Pro', 'electronics', 'Noise-cancelling wireless headphones', 126.00, 50.00, 8, 2, 18, '1234567890009', 'piece', 1),
('ELE-002', 'Phone Case', 'electronics', 'Protective silicone phone case', 15.99, 4.00, 45, 5, 18, '1234567890010', 'piece', 1),
('ELE-003', 'USB Hub', 'electronics', '4-port USB 3.0 hub', 29.99, 10.00, 20, 5, 18, '1234567890011', 'piece', 1),
('GRO-001', 'Whole Wheat Bread', 'grocery', 'Fresh whole wheat bread loaf', 3.99, 1.50, 60, 20, 5, '1234567890012', 'piece', 1),
('GRO-028', 'Organic Oil', 'grocery', 'Premium cold-pressed organic oil', 18.50, 8.00, 26, 5, 5, '1234567890013', 'liter', 1),
('GRO-002', 'Almond Milk', 'grocery', '1L unsweetened almond milk', 4.49, 1.50, 40, 10, 5, '1234567890014', 'liter', 1),
('GRO-003', 'Greek Yogurt', 'grocery', '500g plain Greek yogurt', 6.99, 2.50, 35, 5, 5, '1234567890015', 'piece', 1),
('GRO-004', 'Organic Rice', 'grocery', '2kg bag of organic basmati rice', 14.99, 5.00, 50, 10, 5, '1234567890016', 'kg', 1),
('GRO-005', 'Honey Jar', 'grocery', '500ml raw honey jar', 12.99, 4.00, 30, 5, 5, '1234567890017', 'piece', 1),
('PHM-001', 'Vitamin C Tablets', 'pharmacy', 'Bottle of 100 vitamin C tablets', 8.99, 2.50, 40, 5, 8, '1234567890018', 'piece', 1),
('PHM-021', 'Medicines Kit', 'pharmacy', 'First aid medicine kit with essentials', 42.00, 15.00, 15, 2, 8, '1234567890019', 'piece', 1),
('PHM-002', 'Pain Relief Gel', 'pharmacy', '100ml fast-acting pain relief gel', 5.99, 1.50, 55, 10, 8, '1234567890020', 'piece', 1),
('HOME-001', 'Coffee Maker', 'home', 'Automatic 12-cup coffee maker', 89.99, 35.00, 6, 1, 18, '1234567890021', 'piece', 1),
('HOME-002', 'Toaster', 'home', '2-slice chrome toaster', 34.99, 12.00, 12, 2, 18, '1234567890022', 'piece', 1),
('SPORTS-001', 'Yoga Mat', 'sports', '6mm thick non-slip yoga mat', 25.99, 8.00, 22, 3, 12, '1234567890023', 'piece', 1),
('SPORTS-002', 'Dumbbell Set', 'sports', '5-20kg adjustable dumbbell set', 159.99, 60.00, 4, 1, 12, '1234567890024', 'piece', 1);

INSERT INTO sales (invoice_number, customer, sale_date, subtotal, discount, tax, total, status, payment_method) VALUES
('INV-4781', 'Sarah Blake', 'Jun 2', 210.50, 0, 0, 210.50, 'Paid', 'Card'),
('INV-4775', 'David Chen', 'Jun 1', 86.20, 0, 0, 86.20, 'Paid', 'Cash');

INSERT INTO sale_items (sale_id, sku, name, quantity, price, total) VALUES
((SELECT id FROM sales WHERE invoice_number = 'INV-4781'), 'FSH-002', 'Blue T-Shirt', 2, 24.00, 48.00),
((SELECT id FROM sales WHERE invoice_number = 'INV-4781'), 'GRO-028', 'Organic Oil', 1, 18.50, 18.50),
((SELECT id FROM sales WHERE invoice_number = 'INV-4781'), 'ELE-113', 'Headphones Pro', 1, 126.00, 126.00),
((SELECT id FROM sales WHERE invoice_number = 'INV-4775'), 'GRO-001', 'Whole Wheat Bread', 3, 3.99, 11.97),
((SELECT id FROM sales WHERE invoice_number = 'INV-4775'), 'ELE-002', 'Phone Case', 1, 15.99, 15.99);

INSERT INTO custom_lists (list_name, name, label, type) VALUES
('categories', 'grocery', 'Grocery', NULL),
('categories', 'electronics', 'Electronics', NULL),
('categories', 'fashion', 'Fashion', NULL),
('categories', 'pharmacy', 'Pharmacy', NULL),
('categories', 'home', 'Home & Kitchen', NULL),
('categories', 'sports', 'Sports & Outdoors', NULL),
('categories', 'books', 'Books & Media', NULL),
('tables', 'New Take-away', NULL, 'special'),
('tables', 'New Delivery', NULL, 'special'),
('tables', 'Table 1', NULL, 'table'),
('tables', 'Table 2', NULL, 'table'),
('tables', 'Table 3', NULL, 'table'),
('tables', 'Table 4', NULL, 'table'),
('tables', 'Table 5', NULL, 'table'),
('tables', 'Table 6', NULL, 'table'),
('paymentMethods', 'Cash', NULL, NULL),
('paymentMethods', 'Card', NULL, NULL),
('paymentMethods', 'UPI', NULL, NULL),
('paymentMethods', 'Wallet', NULL, NULL),
('units', 'piece', 'Piece', NULL),
('units', 'kg', 'Kilogram', NULL),
('units', 'liter', 'Liter', NULL),
('units', 'meter', 'Meter', NULL),
('units', 'pack', 'Pack', NULL);
