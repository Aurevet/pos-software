-- simplepos database schema (MySQL 8 / MariaDB 10.5+)
--
-- Fresh install:
--   mysql -u root < server/php/database/schema.sql
--   php server/php/scripts/seed_demo.php          (optional demo data + login)
--
-- Re-running this file DROPS the simplepos database first. Never run it
-- against a database that holds real customer data.

DROP DATABASE IF EXISTS simplepos;
CREATE DATABASE simplepos CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE simplepos;

-- ===== TENANTS (one row per business using this deployment) =====
CREATE TABLE tenants (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  region VARCHAR(64) NOT NULL DEFAULT '',
  timezone VARCHAR(64) NOT NULL DEFAULT 'UTC',
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  status ENUM('active', 'suspended') NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- Per-tenant settings (business details, receipt, tax, invoice numbering).
-- `data` is a JSON object; see SettingsModel::DEFAULTS for every key.
CREATE TABLE tenant_settings (
  tenant_id INT PRIMARY KEY,
  data LONGTEXT NOT NULL,
  invoice_seq INT NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== PLATFORM ADMINS (the SaaS operator; separate session from tenants) =====
CREATE TABLE platform_admins (
  id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL DEFAULT NULL
) ENGINE=InnoDB;

-- ===== USERS (staff logins; each belongs to exactly one tenant) =====
-- username is globally unique: the login form has no tenant selector.
-- role: admin (owner, everything) | manager (catalog, stock, reports,
-- refunds) | cashier (billing, sales history, customers).
CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  display_name VARCHAR(255) NOT NULL DEFAULT '',
  role VARCHAR(32) NOT NULL DEFAULT 'admin',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  last_login_at DATETIME NULL DEFAULT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== PRODUCTS =====
CREATE TABLE products (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  sku VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT '',
  description TEXT NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  cost DECIMAL(12,2) NOT NULL DEFAULT 0,
  stock DECIMAL(12,3) NOT NULL DEFAULT 0,
  min_stock DECIMAL(12,3) NOT NULL DEFAULT 0,
  track_stock TINYINT(1) NOT NULL DEFAULT 1,
  tax DECIMAL(5,2) NOT NULL DEFAULT 0,
  barcode VARCHAR(64) NULL,
  unit VARCHAR(32) NOT NULL DEFAULT 'piece',
  active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_tenant_sku (tenant_id, sku),
  KEY idx_tenant_barcode (tenant_id, barcode),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== CUSTOMERS =====
CREATE TABLE customers (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  name VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NULL,
  email VARCHAR(255) NULL,
  address VARCHAR(500) NULL,
  notes TEXT NULL,
  loyalty_points INT NOT NULL DEFAULT 0,
  total_spent DECIMAL(12,2) NOT NULL DEFAULT 0,
  visits INT NOT NULL DEFAULT 0,
  last_visit_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY unique_tenant_phone (tenant_id, phone),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== SALES =====
-- created_at is written by PHP in the tenant's own timezone, so reports can
-- group by DATE(created_at) directly.
CREATE TABLE sales (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  invoice_number VARCHAR(64) NOT NULL,
  customer_id INT NULL,
  customer_name VARCHAR(255) NOT NULL DEFAULT '',
  customer_phone VARCHAR(32) NOT NULL DEFAULT '',
  order_type VARCHAR(32) NOT NULL DEFAULT 'counter',
  table_name VARCHAR(64) NOT NULL DEFAULT '',
  user_id INT NULL,
  cashier_name VARCHAR(255) NOT NULL DEFAULT '',
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax DECIMAL(12,2) NOT NULL DEFAULT 0,
  round_off DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  paid DECIMAL(12,2) NOT NULL DEFAULT 0,
  change_due DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_method VARCHAR(64) NOT NULL DEFAULT 'Cash',
  notes VARCHAR(500) NOT NULL DEFAULT '',
  points_earned INT NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL DEFAULT 'paid',
  refunded_at DATETIME NULL,
  refund_reason VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  UNIQUE KEY unique_tenant_invoice (tenant_id, invoice_number),
  KEY idx_tenant_created (tenant_id, created_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE sale_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  sale_id INT NOT NULL,
  product_id INT NULL,
  sku VARCHAR(64) NOT NULL DEFAULT '',
  name VARCHAR(255) NOT NULL,
  category VARCHAR(64) NOT NULL DEFAULT '',
  quantity DECIMAL(12,3) NOT NULL DEFAULT 1,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0,
  tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  note VARCHAR(255) NOT NULL DEFAULT '',
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- One row per tender used on a sale (split payments = several rows).
CREATE TABLE sale_payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  sale_id INT NOT NULL,
  method VARCHAR(64) NOT NULL,
  amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  reference VARCHAR(128) NOT NULL DEFAULT '',
  FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE CASCADE,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== STOCK MOVEMENTS (every stock change, for the inventory history) =====
CREATE TABLE stock_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  product_id INT NULL,
  sku VARCHAR(64) NOT NULL DEFAULT '',
  product_name VARCHAR(255) NOT NULL DEFAULT '',
  delta DECIMAL(12,3) NOT NULL,
  stock_after DECIMAL(12,3) NOT NULL DEFAULT 0,
  reason VARCHAR(32) NOT NULL,
  note VARCHAR(255) NOT NULL DEFAULT '',
  reference VARCHAR(64) NOT NULL DEFAULT '',
  user_name VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL,
  KEY idx_tenant_created (tenant_id, created_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== OPEN ORDERS (held bills and running table tabs, shared across devices) =====
CREATE TABLE open_orders (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  order_key VARCHAR(96) NOT NULL,
  label VARCHAR(255) NOT NULL DEFAULT '',
  data LONGTEXT NOT NULL,
  user_name VARCHAR(255) NOT NULL DEFAULT '',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY unique_tenant_key (tenant_id, order_key),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ===== CUSTOM LISTS (categories, tables, payment methods, units) =====
-- categories: name = slug, label = display name, color = tile colour
-- tables:     name = table name, label = area/section, type = 'table'
CREATE TABLE custom_lists (
  id INT AUTO_INCREMENT PRIMARY KEY,
  tenant_id INT NOT NULL,
  list_name VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  label VARCHAR(255) NULL,
  type VARCHAR(64) NULL,
  color VARCHAR(16) NULL,
  sort_order INT NOT NULL DEFAULT 0,
  UNIQUE KEY unique_tenant_list_item (tenant_id, list_name, name),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB;
