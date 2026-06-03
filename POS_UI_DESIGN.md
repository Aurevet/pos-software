# POS Billing Software Design System

## Brand Direction
A modern enterprise POS for retail, supermarkets, pharmacies, electronics, fashion, restaurants, and multi-branch businesses.

Visual style is premium SaaS, blending Apple clarity, Stripe minimalism, Shopify POS usability, Square confidence, Toast hospitality, and modern BI dashboards.

### Design Principles
- Premium, clean minimal layout
- Strong visual hierarchy with clear sectioning
- Spacious, modular card-based UI
- Soft shadows and rounded corners (12px–16px)
- Consistent spacing, typography, and color usage
- Data-first dashboards with polished micro-interactions
- Accessible, enterprise-ready usability

---

## Color Palette
- Primary: `#2563EB`
- Secondary: `#0F172A`
- Success: `#22C55E`
- Warning: `#F59E0B`
- Danger: `#EF4444`
- Background: `#F8FAFC`
- Card: `#FFFFFF`
- Text: `#0F172A`
- Text Secondary: `#64748B`

Accent tokens:
- Glass highlight: `rgba(255, 255, 255, 0.70)`
- Soft shadow: `0 18px 50px rgba(15, 23, 42, 0.08)`
- Border: `rgba(15, 23, 42, 0.08)`

---

## Typography
Primary fonts: Inter, SF Pro Display, Manrope.

- Dashboard Heading: 32px / 40px line-height
- Section Heading: 24px / 32px line-height
- Card Heading: 18px / 26px line-height
- Body Text: 14px / 22px line-height
- Small Text: 12px / 18px line-height

Weight strategy:
- Headlines: 700
- Section titles: 600
- Body: 400
- Labels: 500

---

## Design System
### Components
- Buttons: Filled, Outline, Text, Icon, Ghost, Disabled, Loading
- Inputs: Text, Search, Number, Select, Multi-select, Tags, Date, Switch
- Dropdowns: Single, grouped, search-enabled, action lists
- Tables: Zebra rows, sticky header, row actions, inline filters
- Cards: analytics, list, summary, detail, module
- Charts: line, bar, donut, stacked area, sparkline
- Modals: centered, drawer, confirmation, form wizard
- Tabs: primary, pill, vertical section tabs
- Sidebars: compact, expanded, nested nav, pinned state
- Accordions: content reveal for settings and reports
- Date pickers: range selector, single date, presets

### Interaction states
- Default: subtle border / background
- Hover: elevation + color accent
- Active: solid fill or strong outline
- Disabled: muted and low opacity
- Loading: skeletons, spinners, animated placeholders

### Micro-interactions
- Smooth hover animations on cards, buttons, rows
- Soft elevation changes on hover
- Page transitions with fade and slide
- Loading skeleton screens for data-heavy pages
- Animated charts with subtle entrance motion
- Success checkmarks for completed actions

---

## User Roles and Experience
### Super Admin
Focus on multi-company, multi-branch control, user and plan management, and global reporting.

Primary pages:
- Company Portfolio
- Branch Matrix
- User & Role Management
- Subscription Plans
- Global Reports

### Business Owner
Focus on store operations, inventory, employees, sales, customers, and purchasing.

Primary pages:
- Store Settings
- Product Catalog
- Inventory Control
- Employee Directory
- Sales & CRM
- Purchases

### Cashier
Focus on fast billing, payment capture, returns, and quick customer lookup.

Primary pages:
- POS Billing
- Customer search
- Active bill queue
- Return workflow

### Inventory Manager
Focus on stock movement, warehouses, purchase receipts, and adjustments.

Primary pages:
- Inventory Dashboard
- Stock Movement
- Warehouse Management
- Stock Adjustment

---

## Core Screens
### 1. Login Experience
Screens:
- Login
- Forgot Password
- OTP Verification
- Reset Password

Design features:
- Full-height split layout with branded illustration
- Centered form card with logo and micro copy
- Remember Me checkbox, social login buttons, dark mode toggle
- Strong call-to-action and accessible form validation
- Soft glassmorphism accent behind form controls

### 2. Dashboard
A powerful analytics home for summary and action.

Top KPI cards:
- Today’s Sales
- Monthly Revenue
- Total Orders
- Products Sold
- Net Profit
- Pending Payments

Charts:
- Revenue Trend (line area)
- Sales Comparison (bar)
- Category Performance (treemap or stacked bar)
- Payment Methods (donut)
- Hourly Sales (sparkline)

Widgets:
- Top Selling Products list
- Recent Transactions feed
- Low Stock Alerts
- Customer Insights panel

Note: each widget uses a clean card with accent headers and data badges.

### 3. POS Billing Screen
Central screen for billing flow.

Layout:
- Left side: product discovery
- Right side: cart and checkout summary

Left pane:
- Search bar with barcode scan and voice search icons
- Category tabs: All, Grocery, Electronics, Fashion, Pharmacy
- Product grid cards with image, product name, SKU, price, stock

Right pane:
- Current cart table with product name, quantity controls, price, discount, tax, remove action
- Summary card with subtotal, discount, tax, grand total
- Payment options with large pill buttons: Cash, Card, UPI, Wallet, Split Payment
- Action row: Hold Bill, Save Draft, Print Bill, Generate Invoice

Key UX:
- Keyboard shortcuts for search, add, pay, hold
- Offline mode indicator and quick restore
- Toast notifications for adds, removals, errors
- Confirmation modals for hold, clear cart, finalize payment

### 4. Product Management
#### Product List
Table columns:
- Image
- SKU
- Product Name
- Category
- Brand
- Price
- Stock
- Status

Features:
- Search, filters, bulk actions
- Quick inline edit and status toggle
- Export and import buttons

#### Add Product
Form fields:
- Product Name
- SKU
- Barcode
- Brand
- Category
- Cost Price
- Selling Price
- Tax
- Supplier
- Images

Design notes:
- Two-column responsive layout
- Stepper or tabs for basic details, pricing, inventory, media

### 5. Inventory Management
Screens:
- Inventory Dashboard
- Stock Movement
- Warehouse Management
- Stock Adjustment

Dashboard cards:
- Total Stock
- Out of Stock
- Low Stock
- Stock Value

Stock Movement:
- Inward, Outward, Transfers tabs
- Table with source, destination, quantity, date, status

Warehouse Management:
- Warehouse cards with capacity, locations, stock value
- Bin location list with search and assignments

Stock Adjustment:
- Issue forms for damaged, lost, expired stock
- Approval workflow and audit notes

### 6. Purchase Management
Workflow:
- Create PO → Approval → Goods Received → Stock Updated

Features:
- Purchase Orders
- GRN Management
- Supplier Invoices
- Vendor Payments

Interface:
- PO list with status badges
- Supplier detail drawer with outstanding and shipment history
- Approval action buttons and timeline

### 7. Sales Management
Screens:
- Sales Orders
- Invoices
- Quotations
- Delivery Notes

Features:
- Status tracking
- Customer mapping
- Sales analytics widgets

Details:
- Order timeline, invoice preview, customer link, payment status badge

### 8. Customer Management
Profile fields:
- Name, Mobile, Email, Address, GST Number

Features:
- Loyalty points
- Purchase history
- Credit balance
- Customer groups

Design:
- Profile card, activity timeline, summary stats
- Quick actions for new invoice, raise credit, add note

### 9. Supplier Management
Features:
- Supplier profiles
- Purchase history
- Outstanding payments
- Rating system

UI:
- Supplier grid or card list
- Supplier overview with score, last order, total due

### 10. Employee Management
Modules:
- Staff directory
- Attendance
- Shift management
- Payroll overview

Employee profile:
- Personal details
- Performance metrics
- Sales metrics

Design:
- Employee cards, filter by role, shift calendar preview

### 11. Expense Management
Tracks:
- Rent, utilities, salaries, maintenance

Features:
- Expense categories
- Recurring expenses
- Approval workflow

Design:
- Expense cards with category tags
- Recurring toggle, approval badges

### 12. Returns & Refunds
Features:
- Return products
- Refund processing
- Exchange workflows

Displays:
- Return reason
- Approval status
- Refund amount and payment method

### 13. Reports & Analytics
Premium BI dashboards with export.

Reports:
- Sales, Product, Inventory, Tax, Profit & Loss, Customer

Filters:
- Date, Branch, Category, Employee

Export:
- PDF, Excel, CSV

Design:
- Report filter bar, metric summary strip, responsive data tables
- Drilldowns with chart+table combination

### 14. Multi-Branch Management
Features:
- Branch dashboard
- Stock transfer
- Branch comparison
- Branch performance

UI:
- Branch cards with revenue and stock status
- Comparison charts and transfer action buttons

### 15. Accounting Module
Features:
- Ledger, journal entries, trial balance, profit & loss, balance sheet

UI:
- Account tree view, entry table, period filter, summary tiles

### 16. GST & Tax Management
Features:
- GST calculation
- HSN codes
- Tax reports
- E-invoicing

Design:
- Tax configuration panel, HSN lookup search, compliance cards

### 17. Notification Center
Notifications:
- Low stock
- Payment due
- Order status
- System updates

Design:
- Bell menu with unread badge
- Toasts for transient actions
- Notification center sidebar with filters

### 18. Settings
Sections:
- General: Business information, logo, address
- Billing: Invoice settings, receipt design
- User Roles: RBAC permissions
- Integrations: Payment gateways, WhatsApp, SMS, Email

UI:
- Tabbed settings with summary and edit sections
- Permission matrix table

---

## Mobile POS Design
Dedicated mobile experience with bottom navigation.

Screens:
- Dashboard
- Billing
- Inventory
- Customer Management
- Reports

Mobile patterns:
- Full-screen cards
- Bottom nav with primary actions
- Compact search and quick-add controls
- Slide-up checkout panel for billing

---

## UX Requirements
- Keyboard shortcuts for navigation and checkout
- Fast billing flow with search, scan, add, pay
- Barcode support and voice search
- Offline mode indicator with sync status
- Loading and skeleton states
- Empty and error states with helpful actions
- Success states with toast and confirmation
- Confirmation modals for destructive actions
- Accessibility support for keyboard navigation and contrast

---

## Recommended UI Layout
1. Global app shell with left navigation + top utility bar
2. Page title and quick action bar
3. Data summary strip or KPI row
4. Primary content grid with analytics, tables, cards
5. Right-side contextual panel for details, filters, or actions

---

## Sample Component Guidelines
### Buttons
- Primary: Solid blue `#2563EB` with white text
- Secondary: White with blue border and text
- Success: Green background with subtle glow
- Warning: Amber background with dark text
- Danger: Red background with white text

### Cards
- Background: `#FFFFFF`
- Border radius: `16px`
- Shadow: `0 18px 50px rgba(15, 23, 42, 0.08)`
- Spacing: 24px padding inside cards

### Forms
- Input background: `#F8FAFC`
- Border: `1px solid rgba(15, 23, 42, 0.08)`
- Focus ring: `0 0 0 4px rgba(37, 99, 235, 0.16)`
- Label color: `#0F172A`

### Tables
- Header background: `#F8FAFC`
- Row hover: `rgba(37, 99, 235, 0.06)`
- Badges: rounded pill status chips

### Charts
- Revenue line: `#2563EB`
- Comparison series: `#2563EB`, `#64748B`, `#22C55E`
- Category bars: soft gradient fills

---

## Deliverables
- Enterprise-grade POS UI design system
- Detailed page structure for all modules
- Premium SaaS dashboard layout and POS flow
- Mobile POS navigation and workflows
- UX states, interactions, and accessibility guidance

This document can be used as the foundation for a high-fidelity UI design system, component library, and product roadmap for a premium POS billing platform.