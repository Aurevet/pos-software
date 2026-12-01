<?php
namespace App\Models;

use App\Framework\BillCalculator;
use App\Framework\Database;

class SaleModel
{
    private static function mapRow($row, array $items, array $payments)
    {
        return [
            'id' => (string) $row['id'],
            'invoiceNumber' => $row['invoice_number'],
            'customerId' => $row['customer_id'] ? (string) $row['customer_id'] : null,
            'customerName' => $row['customer_name'],
            'customerPhone' => $row['customer_phone'],
            'orderType' => $row['order_type'],
            'tableName' => $row['table_name'],
            'cashierName' => $row['cashier_name'],
            'subtotal' => (float) $row['subtotal'],
            'discount' => (float) $row['discount'],
            'tax' => (float) $row['tax'],
            'roundOff' => (float) $row['round_off'],
            'total' => (float) $row['total'],
            'paid' => (float) $row['paid'],
            'changeDue' => (float) $row['change_due'],
            'paymentMethod' => $row['payment_method'],
            'notes' => $row['notes'],
            'pointsEarned' => (int) $row['points_earned'],
            'status' => $row['status'],
            'refundedAt' => $row['refunded_at'],
            'refundReason' => $row['refund_reason'],
            'createdAt' => $row['created_at'],
            'items' => $items,
            'payments' => $payments,
        ];
    }

    private static function mapItemRow($row)
    {
        return [
            'productId' => $row['product_id'] ? (string) $row['product_id'] : null,
            'sku' => $row['sku'],
            'name' => $row['name'],
            'category' => $row['category'],
            'quantity' => (float) $row['quantity'],
            'price' => (float) $row['price'],
            'discount' => (float) $row['discount'],
            'taxRate' => (float) $row['tax_rate'],
            'taxAmount' => (float) $row['tax_amount'],
            'total' => (float) $row['total'],
            'note' => $row['note'],
        ];
    }

    // Attaches items + payments to a set of sale rows in two queries.
    private static function hydrate($tenantId, array $rows)
    {
        if (!$rows) {
            return [];
        }
        $db = Database::connection();
        $ids = array_column($rows, 'id');
        $in = implode(',', array_fill(0, count($ids), '?'));

        $stmt = $db->prepare("SELECT * FROM sale_items WHERE sale_id IN ($in) AND tenant_id = ? ORDER BY id");
        $stmt->execute(array_merge($ids, [$tenantId]));
        $items = [];
        foreach ($stmt->fetchAll() as $r) {
            $items[$r['sale_id']][] = self::mapItemRow($r);
        }

        $stmt = $db->prepare("SELECT * FROM sale_payments WHERE sale_id IN ($in) AND tenant_id = ? ORDER BY id");
        $stmt->execute(array_merge($ids, [$tenantId]));
        $payments = [];
        foreach ($stmt->fetchAll() as $r) {
            $payments[$r['sale_id']][] = ['method' => $r['method'], 'amount' => (float) $r['amount'], 'reference' => $r['reference']];
        }

        return array_map(function ($row) use ($items, $payments) {
            return self::mapRow($row, $items[$row['id']] ?? [], $payments[$row['id']] ?? []);
        }, $rows);
    }

    public static function find($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ?');
        $stmt->execute([$id, $tenantId]);
        $row = $stmt->fetch();
        return $row ? self::hydrate($tenantId, [$row])[0] : null;
    }

    public static function search($tenantId, array $f)
    {
        $where = ['tenant_id = ?'];
        $params = [$tenantId];
        if (!empty($f['from'])) {
            $where[] = 'created_at >= ?';
            $params[] = $f['from'] . ' 00:00:00';
        }
        if (!empty($f['to'])) {
            $where[] = 'created_at <= ?';
            $params[] = $f['to'] . ' 23:59:59';
        }
        if (!empty($f['status'])) {
            $where[] = 'status = ?';
            $params[] = $f['status'];
        }
        if (!empty($f['customerId'])) {
            $where[] = 'customer_id = ?';
            $params[] = $f['customerId'];
        }
        if (!empty($f['paymentMethod'])) {
            $where[] = 'id IN (SELECT sale_id FROM sale_payments WHERE tenant_id = ? AND method = ?)';
            $params[] = $tenantId;
            $params[] = $f['paymentMethod'];
        }
        if (!empty($f['q'])) {
            $where[] = '(invoice_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ?)';
            $like = '%' . $f['q'] . '%';
            array_push($params, $like, $like, $like);
        }
        $whereSql = implode(' AND ', $where);
        $db = Database::connection();

        $count = $db->prepare("SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'paid' THEN total ELSE 0 END), 0) AS revenue FROM sales WHERE $whereSql");
        $count->execute($params);
        $summary = $count->fetch();

        $limit = min(200, max(1, (int) ($f['limit'] ?? 50)));
        $offset = max(0, (int) ($f['offset'] ?? 0));
        $stmt = $db->prepare("SELECT * FROM sales WHERE $whereSql ORDER BY created_at DESC, id DESC LIMIT $limit OFFSET $offset");
        $stmt->execute($params);

        return [
            'items' => self::hydrate($tenantId, $stmt->fetchAll()),
            'total' => (int) $summary['n'],
            'revenue' => (float) $summary['revenue'],
        ];
    }

    /**
     * Records a completed sale. Totals are recomputed here from the items;
     * the client's preview totals are ignored.
     */
    public static function create($tenantId, array $payload, array $user)
    {
        $db = Database::connection();
        $settings = SettingsModel::get($tenantId);

        // Resolve catalogue products so tax rate and category come from the
        // server, not the client.
        $productIds = array_filter(array_map(function ($i) { return (int) ($i['productId'] ?? 0); }, $payload['items']));
        $products = [];
        if ($productIds) {
            $in = implode(',', array_fill(0, count($productIds), '?'));
            $stmt = $db->prepare("SELECT * FROM products WHERE tenant_id = ? AND id IN ($in)");
            $stmt->execute(array_merge([$tenantId], array_values($productIds)));
            foreach ($stmt->fetchAll() as $p) {
                $products[$p['id']] = $p;
            }
        }

        $items = [];
        foreach ($payload['items'] as $raw) {
            $pid = (int) ($raw['productId'] ?? 0);
            $product = $products[$pid] ?? null;
            $qty = (float) ($raw['quantity'] ?? 0);
            if ($qty <= 0) {
                continue;
            }
            $items[] = [
                'productId' => $product ? $pid : null,
                'sku' => $product ? $product['sku'] : (string) ($raw['sku'] ?? ''),
                'name' => $product ? $product['name'] : trim((string) ($raw['name'] ?? 'Item')),
                'category' => $product ? $product['category'] : '',
                'price' => isset($raw['price']) ? (float) $raw['price'] : ($product ? (float) $product['price'] : 0),
                'quantity' => $qty,
                'discount' => (float) ($raw['discount'] ?? 0),
                'taxRate' => $product ? (float) $product['tax'] : (float) ($raw['taxRate'] ?? 0),
                'note' => mb_substr(trim((string) ($raw['note'] ?? '')), 0, 255),
            ];
        }
        if (!$items) {
            throw new \InvalidArgumentException('The bill has no items');
        }

        $bill = BillCalculator::calculate($items, (array) ($payload['billDiscount'] ?? []), $settings);
        $total = $bill['total'];

        // Payments: default to a single cash payment of the exact total.
        $payments = [];
        foreach ((array) ($payload['payments'] ?? []) as $p) {
            $amount = BillCalculator::r2($p['amount'] ?? 0);
            $method = trim((string) ($p['method'] ?? ''));
            if ($amount > 0 && $method !== '') {
                $payments[] = ['method' => $method, 'amount' => $amount, 'reference' => mb_substr((string) ($p['reference'] ?? ''), 0, 128)];
            }
        }
        if (!$payments) {
            $payments[] = ['method' => 'Cash', 'amount' => $total, 'reference' => ''];
        }
        $paid = BillCalculator::r2(array_sum(array_column($payments, 'amount')));
        if ($paid + 0.001 < $total) {
            throw new \InvalidArgumentException('Payment is short by ' . number_format($total - $paid, 2));
        }
        $change = BillCalculator::r2($paid - $total);
        // Change is handed back in cash: net it off the cash tender so the
        // per-method totals in reports equal money actually kept.
        if ($change > 0) {
            $remaining = $change;
            foreach ($payments as &$p) {
                if (strcasecmp($p['method'], 'Cash') === 0 && $remaining > 0) {
                    $take = min($p['amount'], $remaining);
                    $p['amount'] = BillCalculator::r2($p['amount'] - $take);
                    $remaining = BillCalculator::r2($remaining - $take);
                }
            }
            unset($p);
            if ($remaining > 0) {
                throw new \InvalidArgumentException('Only cash payments can exceed the total');
            }
        }
        $usedMethods = array_values(array_unique(array_column(
            array_filter($payments, function ($p) { return $p['amount'] > 0; }),
            'method'
        )));
        $paymentLabel = count($usedMethods) > 1 ? 'Split' : ($usedMethods[0] ?? $payments[0]['method']);

        $db->beginTransaction();
        try {
            // Customer: an existing id, or find-or-create by phone.
            $customerId = null;
            $customerName = trim((string) ($payload['customer']['name'] ?? ''));
            $customerPhone = preg_replace('/[^0-9+]/', '', (string) ($payload['customer']['phone'] ?? ''));
            if (!empty($payload['customerId'])) {
                $c = CustomerModel::findById($tenantId, $payload['customerId']);
                if ($c) {
                    $customerId = (int) $c['id'];
                    $customerName = $c['name'];
                    $customerPhone = $c['phone'];
                }
            } elseif ($customerPhone !== '') {
                $c = CustomerModel::findByPhone($tenantId, $customerPhone)
                    ?: CustomerModel::create($tenantId, ['name' => $customerName ?: 'Customer ' . substr($customerPhone, -4), 'phone' => $customerPhone]);
                $customerId = (int) $c['id'];
                $customerName = $c['name'];
            }

            $invoiceNumber = SettingsModel::nextInvoiceNumber($tenantId, $settings['invoicePrefix']);
            $points = ($customerId && $settings['loyaltyEnabled'])
                ? (int) floor($total / 100 * (float) $settings['loyaltyPointsPer100'])
                : 0;
            $orderType = in_array($payload['orderType'] ?? '', ['counter', 'dine-in', 'takeaway', 'delivery'], true) ? $payload['orderType'] : 'counter';

            $db->prepare(
                'INSERT INTO sales (tenant_id, invoice_number, customer_id, customer_name, customer_phone, order_type, table_name,
                    user_id, cashier_name, subtotal, discount, tax, round_off, total, paid, change_due, payment_method, notes,
                    points_earned, status, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, "paid", ?)'
            )->execute([
                $tenantId, $invoiceNumber, $customerId, $customerName ?: 'Walk-in', (string) $customerPhone, $orderType,
                mb_substr((string) ($payload['tableName'] ?? ''), 0, 64),
                $user['id'], $user['name'], $bill['subtotal'], $bill['discount'], $bill['tax'], $bill['roundOff'], $total,
                $paid, $change, $paymentLabel, mb_substr(trim((string) ($payload['notes'] ?? '')), 0, 500),
                $points, date('Y-m-d H:i:s'),
            ]);
            $saleId = (int) $db->lastInsertId();

            $itemStmt = $db->prepare(
                'INSERT INTO sale_items (tenant_id, sale_id, product_id, sku, name, category, quantity, price, discount, tax_rate, tax_amount, total, note)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
            );
            foreach ($bill['lines'] as $line) {
                $itemStmt->execute([
                    $tenantId, $saleId, $line['productId'], $line['sku'], $line['name'], $line['category'], $line['quantity'],
                    $line['price'], $line['discount'], $line['taxRate'], $line['taxAmount'], $line['total'], $line['note'],
                ]);
                if ($line['productId']) {
                    StockModel::adjust($tenantId, $line['productId'], -$line['quantity'], 'sale', '', $invoiceNumber, $user['name']);
                }
            }

            $payStmt = $db->prepare('INSERT INTO sale_payments (tenant_id, sale_id, method, amount, reference) VALUES (?, ?, ?, ?, ?)');
            foreach ($payments as $p) {
                if ($p['amount'] > 0 || count($payments) === 1) {
                    $payStmt->execute([$tenantId, $saleId, $p['method'], $p['amount'], $p['reference']]);
                }
            }

            if ($customerId) {
                CustomerModel::recordSale($tenantId, $customerId, $total, $points, 1);
            }

            if (!empty($payload['openOrderKey'])) {
                OpenOrderModel::delete($tenantId, $payload['openOrderKey']);
            }

            $db->commit();
        } catch (\Throwable $e) {
            $db->rollBack();
            throw $e;
        }

        return self::find($tenantId, $saleId);
    }

    // Full refund: marks the sale refunded, puts stock back, and reverses
    // the customer's stats and points.
    public static function refund($tenantId, $id, $reason, array $user)
    {
        $db = Database::connection();
        $db->beginTransaction();
        try {
            $stmt = $db->prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ? FOR UPDATE');
            $stmt->execute([$id, $tenantId]);
            $sale = $stmt->fetch();
            if (!$sale) {
                throw new \InvalidArgumentException('Sale not found');
            }
            if ($sale['status'] !== 'paid') {
                throw new \InvalidArgumentException('This sale has already been refunded');
            }

            $db->prepare('UPDATE sales SET status = "refunded", refunded_at = ?, refund_reason = ? WHERE id = ? AND tenant_id = ?')
                ->execute([date('Y-m-d H:i:s'), mb_substr($reason ?: 'Refund', 0, 255), $id, $tenantId]);

            $items = $db->prepare('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?');
            $items->execute([$id, $tenantId]);
            foreach ($items->fetchAll() as $item) {
                if ($item['product_id']) {
                    StockModel::adjust($tenantId, $item['product_id'], (float) $item['quantity'], 'refund', $reason, $sale['invoice_number'], $user['name']);
                }
            }

            if ($sale['customer_id']) {
                CustomerModel::recordSale($tenantId, $sale['customer_id'], (float) $sale['total'], (int) $sale['points_earned'], -1);
            }
            $db->commit();
        } catch (\Throwable $e) {
            $db->rollBack();
            throw $e;
        }
        return self::find($tenantId, $id);
    }
}
