<?php
// Creates a fully populated demo business: catalogue, tables, customers,
// three staff logins and ~30 days of realistic sales history, so the
// dashboard and reports have something to show.
//
//   php scripts/seed_demo.php            (30 days of history)
//   php scripts/seed_demo.php --days 7   (quicker, e.g. for a cloud database)
//
// Logins created:  owner / owner123   manager / manager123   cashier / cashier123
// Run it once on a fresh database (after importing database/schema.sql).

require __DIR__ . '/cli.php';

use App\Framework\Database;
use App\Models\CustomerModel;
use App\Models\ListModel;
use App\Models\OpenOrderModel;
use App\Models\ProductModel;
use App\Models\SaleModel;
use App\Models\SettingsModel;
use App\Models\TenantModel;
use App\Models\UserModel;

date_default_timezone_set('Asia/Kolkata');
mt_srand(20261201);
$db = Database::connection();

if (UserModel::findByUsername('owner')) {
    fwrite(STDERR, "Demo data already exists (user 'owner' found). Re-import schema.sql to start fresh.\n");
    exit(1);
}

$tenantId = TenantModel::create(['name' => 'Brew & Bake Café', 'currency' => 'INR', 'timezone' => 'Asia/Kolkata', 'region' => 'IN']);
SettingsModel::update($tenantId, [
    'businessName' => 'Brew & Bake Café',
    'address' => '12, 80 Feet Road, Indiranagar, Bengaluru 560038',
    'phone' => '+91 80 4123 9876',
    'email' => 'hello@brewandbake.example',
    'taxId' => '29ABCDE1234F1Z5',
    'taxLabel' => 'GST',
    'locale' => 'en-IN',
    'invoicePrefix' => 'BB-',
    'receiptFooter' => 'Thank you! Follow us @brewandbake',
    'roundTotals' => true,
    'pricesIncludeTax' => false,
    'loyaltyPointsPer100' => 2,
]);

// Replace the starter lists with the café's own.
$db->prepare("DELETE FROM custom_lists WHERE tenant_id = ? AND list_name IN ('categories', 'tables')")->execute([$tenantId]);
$categories = [
    ['coffee', 'Coffee', '#8A5A3B'],
    ['tea', 'Tea', '#4D7C0F'],
    ['bakery', 'Bakery', '#C2410C'],
    ['meals', 'Meals', '#B42318'],
    ['desserts', 'Desserts', '#BE185D'],
    ['beverages', 'Beverages', '#0369A1'],
    ['merch', 'Merchandise', '#4F46E5'],
];
foreach ($categories as [$slug, $label, $color]) {
    ListModel::create($tenantId, 'categories', ['name' => $slug, 'label' => $label, 'color' => $color]);
}
$tables = [
    ['T1', 'Indoor'], ['T2', 'Indoor'], ['T3', 'Indoor'], ['T4', 'Indoor'], ['T5', 'Indoor'], ['T6', 'Indoor'],
    ['W1', 'Window'], ['W2', 'Window'], ['P1', 'Patio'], ['P2', 'Patio'], ['P3', 'Patio'], ['P4', 'Patio'],
];
foreach ($tables as [$name, $area]) {
    ListModel::create($tenantId, 'tables', ['name' => $name, 'label' => $area, 'type' => 'table']);
}
$db->prepare("INSERT INTO custom_lists (tenant_id, list_name, name, sort_order) VALUES (?, 'paymentMethods', 'Wallet', 9)")->execute([$tenantId]);

// [sku, name, category, price, cost, tax, trackStock, stock, minStock, unit, barcode]
$catalogue = [
    ['COF-01', 'Espresso', 'coffee', 120, 28, 5, 0, 0, 0, 'piece', ''],
    ['COF-02', 'Cappuccino', 'coffee', 180, 42, 5, 0, 0, 0, 'piece', ''],
    ['COF-03', 'Café Latte', 'coffee', 190, 45, 5, 0, 0, 0, 'piece', ''],
    ['COF-04', 'Americano', 'coffee', 150, 30, 5, 0, 0, 0, 'piece', ''],
    ['COF-05', 'Flat White', 'coffee', 200, 48, 5, 0, 0, 0, 'piece', ''],
    ['COF-06', 'Cold Brew', 'coffee', 220, 50, 5, 0, 0, 0, 'piece', ''],
    ['COF-07', 'Mocha', 'coffee', 210, 52, 5, 0, 0, 0, 'piece', ''],
    ['COF-08', 'Hazelnut Frappé', 'coffee', 240, 60, 5, 0, 0, 0, 'piece', ''],
    ['TEA-01', 'Masala Chai', 'tea', 80, 15, 5, 0, 0, 0, 'piece', ''],
    ['TEA-02', 'Green Tea', 'tea', 110, 20, 5, 0, 0, 0, 'piece', ''],
    ['TEA-03', 'Iced Lemon Tea', 'tea', 140, 28, 5, 0, 0, 0, 'piece', ''],
    ['TEA-04', 'Earl Grey', 'tea', 120, 22, 5, 0, 0, 0, 'piece', ''],
    ['BAK-01', 'Butter Croissant', 'bakery', 110, 38, 5, 1, 400, 15, 'piece', ''],
    ['BAK-02', 'Chocolate Muffin', 'bakery', 120, 40, 5, 1, 300, 12, 'piece', ''],
    ['BAK-03', 'Blueberry Muffin', 'bakery', 130, 44, 5, 1, 260, 12, 'piece', ''],
    ['BAK-04', 'Cinnamon Roll', 'bakery', 140, 46, 5, 1, 230, 10, 'piece', ''],
    ['BAK-05', 'Banana Bread', 'bakery', 150, 50, 5, 1, 160, 8, 'piece', ''],
    ['BAK-06', 'Garlic Focaccia', 'bakery', 160, 52, 5, 1, 130, 8, 'piece', ''],
    ['MEA-01', 'Veg Club Sandwich', 'meals', 220, 80, 5, 0, 0, 0, 'piece', ''],
    ['MEA-02', 'Chicken Pesto Panini', 'meals', 280, 110, 5, 0, 0, 0, 'piece', ''],
    ['MEA-03', 'Paneer Tikka Wrap', 'meals', 240, 90, 5, 0, 0, 0, 'piece', ''],
    ['MEA-04', 'Penne Arrabbiata', 'meals', 290, 100, 5, 0, 0, 0, 'piece', ''],
    ['MEA-05', 'Caesar Salad', 'meals', 260, 95, 5, 0, 0, 0, 'piece', ''],
    ['MEA-06', 'Avocado Toast', 'meals', 310, 130, 5, 0, 0, 0, 'piece', ''],
    ['DES-01', 'Tiramisu', 'desserts', 240, 85, 5, 1, 140, 6, 'piece', ''],
    ['DES-02', 'NY Cheesecake', 'desserts', 260, 95, 5, 1, 120, 6, 'piece', ''],
    ['DES-03', 'Walnut Brownie', 'desserts', 140, 45, 5, 1, 220, 10, 'piece', ''],
    ['BEV-01', 'Mineral Water 500ml', 'beverages', 30, 12, 12, 1, 260, 24, 'piece', '8901058000017'],
    ['BEV-02', 'Fresh Orange Juice', 'beverages', 160, 55, 5, 0, 0, 0, 'piece', ''],
    ['BEV-03', 'Sparkling Water', 'beverages', 90, 40, 12, 1, 90, 12, 'piece', '8901058000024'],
    ['BEV-04', 'Bottled Cold Coffee', 'beverages', 120, 55, 12, 1, 70, 12, 'piece', '8901058000031'],
    ['MER-01', 'House Blend Beans 250g', 'merch', 650, 320, 5, 1, 40, 8, 'pack', '8906012340011'],
    ['MER-02', 'Ceramic Mug', 'merch', 450, 180, 18, 1, 22, 5, 'piece', '8906012340028'],
    ['MER-03', 'Travel Tumbler', 'merch', 899, 410, 18, 1, 9, 4, 'piece', '8906012340035'],
    ['MER-04', 'French Press 600ml', 'merch', 1499, 780, 18, 1, 6, 3, 'piece', '8906012340042'],
    ['MER-05', 'Drip Coffee Bags (10)', 'merch', 399, 170, 5, 1, 30, 6, 'box', '8906012340059'],
];
$products = [];
foreach ($catalogue as [$sku, $name, $cat, $price, $cost, $tax, $track, $stock, $min, $unit, $barcode]) {
    $products[] = ProductModel::create($tenantId, [
        'sku' => $sku, 'name' => $name, 'category' => $cat, 'price' => $price, 'cost' => $cost, 'tax' => $tax,
        'trackStock' => $track, 'stock' => $stock, 'minStock' => $min, 'unit' => $unit, 'barcode' => $barcode,
    ], 'System');
}

$people = [
    ['Ananya Rao', '9845012345'], ['Rohan Mehta', '9886023456'], ['Priya Nair', '9900134567'],
    ['Karthik Iyer', '9741045678'], ['Sneha Kulkarni', '9008156789'], ['Arjun Shetty', '9886267890'],
    ['Meera Pillai', '9945378901'], ['Vikram Desai', '9611489012'], ['Divya Menon', '9035590123'],
    ['Aditya Bose', '9448601234'], ['Ishita Kapoor', '9972712345'], ['Nikhil Joshi', '9663823456'],
    ['Farah Khan', '9739934567'], ['Sameer Reddy', '9980045678'],
];
$customers = [];
foreach ($people as [$name, $phone]) {
    $customers[] = CustomerModel::create($tenantId, ['name' => $name, 'phone' => $phone]);
}

$users = [];
foreach ([['owner', 'owner123', 'Aarav Sharma', 'admin'], ['manager', 'manager123', 'Neha Gupta', 'manager'], ['cashier', 'cashier123', 'Ravi Kumar', 'cashier']] as [$u, $p, $n, $r]) {
    $id = UserModel::create($tenantId, ['username' => $u, 'passwordHash' => password_hash($p, PASSWORD_BCRYPT), 'displayName' => $n, 'role' => $r]);
    $users[] = ['id' => $id, 'name' => $n];
}
$tills = [$users[2], $users[2], $users[1], $users[0]];

// ---- sales history ----
$weighted = function (array $weights) {
    $sum = array_sum($weights);
    $r = mt_rand(1, $sum);
    foreach ($weights as $key => $w) {
        if (($r -= $w) <= 0) {
            return $key;
        }
    }
    return array_key_first($weights);
};
$byCategory = [];
foreach ($products as $p) {
    $byCategory[$p['category']][] = $p;
}
$categoryWeights = ['coffee' => 38, 'tea' => 12, 'bakery' => 20, 'meals' => 14, 'desserts' => 8, 'beverages' => 6, 'merch' => 2];
$hourWeights = [8 => 4, 9 => 9, 10 => 10, 11 => 7, 12 => 6, 13 => 9, 14 => 7, 15 => 5, 16 => 6, 17 => 8, 18 => 8, 19 => 7, 20 => 5, 21 => 3];

$now = time();
$created = 0;
$days = max(1, min(90, (int) argValue('days', 30)));   // --days 7 for a faster seed over the internet
for ($daysAgo = $days - 1; $daysAgo >= 0; $daysAgo--) {
    $day = strtotime("-$daysAgo days", strtotime('today'));
    $weekend = in_array((int) date('N', $day), [6, 7], true);
    $orders = mt_rand(14, 24) + ($weekend ? mt_rand(6, 12) : 0);

    $times = [];
    for ($i = 0; $i < $orders; $i++) {
        $ts = $day + $weighted($hourWeights) * 3600 + mt_rand(0, 3599);
        if ($ts < $now - 300) {
            $times[] = $ts;
        }
    }
    sort($times);

    foreach ($times as $ts) {
        $items = [];
        $lineCount = $weighted([1 => 30, 2 => 38, 3 => 22, 4 => 10]);
        for ($l = 0; $l < $lineCount; $l++) {
            $pool = $byCategory[$weighted($categoryWeights)];
            $p = $pool[mt_rand(0, count($pool) - 1)];
            $items[$p['id']] = [
                'productId' => $p['id'],
                'price' => $p['price'],
                'quantity' => ($items[$p['id']]['quantity'] ?? 0) + ($p['category'] === 'merch' ? 1 : $weighted([1 => 75, 2 => 20, 3 => 5])),
            ];
        }

        $type = $weighted(['counter' => 40, 'dine-in' => 38, 'takeaway' => 16, 'delivery' => 6]);
        $payload = [
            'items' => array_values($items),
            'orderType' => $type,
            'tableName' => $type === 'dine-in' ? $tables[mt_rand(0, count($tables) - 1)][0] : '',
            'billDiscount' => mt_rand(1, 100) <= 8 ? ['type' => 'percent', 'value' => 10] : [],
        ];
        if (mt_rand(1, 100) <= 38) {
            $payload['customerId'] = $customers[mt_rand(0, count($customers) - 1)]['id'];
        }

        // Preview the total to build realistic tenders.
        $settings = SettingsModel::get($tenantId);
        $preview = \App\Framework\BillCalculator::calculate(array_map(function ($i) use ($products) {
            foreach ($products as $p) {
                if ($p['id'] === $i['productId']) {
                    return $i + ['taxRate' => $p['tax']];
                }
            }
            return $i;
        }, $payload['items']), $payload['billDiscount'], $settings);
        $total = $preview['total'];
        $method = $weighted(['UPI' => 46, 'Cash' => 28, 'Card' => 22, 'Wallet' => 4]);
        if ($method === 'Cash') {
            $tender = $total <= 100 ? 100 : ($total <= 200 ? 200 : ($total <= 500 ? 500 : ceil($total / 100) * 100));
            $payload['payments'] = [['method' => 'Cash', 'amount' => mt_rand(1, 3) === 1 ? $total : $tender]];
        } elseif (mt_rand(1, 100) <= 5 && $total > 300) {
            $payload['payments'] = [['method' => 'Cash', 'amount' => 200], ['method' => 'UPI', 'amount' => $total - 200]];
        } else {
            $payload['payments'] = [['method' => $method, 'amount' => $total]];
        }

        $sale = SaleModel::create($tenantId, $payload, $tills[mt_rand(0, count($tills) - 1)]);
        $stamp = date('Y-m-d H:i:s', $ts);
        $db->prepare('UPDATE sales SET created_at = ? WHERE id = ?')->execute([$stamp, $sale['id']]);
        $db->prepare('UPDATE stock_movements SET created_at = ? WHERE tenant_id = ? AND reference = ?')->execute([$stamp, $tenantId, $sale['invoiceNumber']]);
        if (!empty($payload['customerId'])) {
            $db->prepare('UPDATE customers SET last_visit_at = ? WHERE id = ?')->execute([$stamp, $payload['customerId']]);
        }
        $created++;

        if (mt_rand(1, 250) === 1) {
            SaleModel::refund($tenantId, $sale['id'], 'Customer complaint — wrong order', $users[1]);
        }
    }
}

// Two running table tabs so the floor view has live orders.
$find = function ($sku) use ($products) {
    foreach ($products as $p) {
        if ($p['sku'] === $sku) {
            return $p;
        }
    }
};
foreach ([['T2', [['COF-02', 2], ['BAK-01', 2]]], ['P1', [['MEA-02', 1], ['MEA-05', 1], ['BEV-02', 2]]]] as [$table, $lines]) {
    $cart = [];
    foreach ($lines as [$sku, $qty]) {
        $p = $find($sku);
        $cart[] = ['productId' => $p['id'], 'sku' => $p['sku'], 'name' => $p['name'], 'price' => $p['price'], 'taxRate' => $p['tax'], 'quantity' => $qty, 'discount' => 0, 'note' => ''];
    }
    OpenOrderModel::save($tenantId, "table:$table", $table, [
        'orderType' => 'dine-in', 'tableName' => $table, 'items' => $cart, 'customer' => null,
        'billDiscount' => ['type' => 'amount', 'value' => 0], 'notes' => '', 'openedAt' => date('c', time() - mt_rand(600, 2400)),
    ], 'Ravi Kumar');
}

echo "Demo business created (tenant #$tenantId) with " . count($products) . " products, " . count($customers) . " customers and $created sales.\n";
echo "Logins:  owner / owner123   manager / manager123   cashier / cashier123\n";
