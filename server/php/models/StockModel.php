<?php
namespace App\Models;

use App\Framework\Database;

// Every stock change (sale, refund, restock, manual adjustment) goes through
// here so the inventory history is a complete ledger.
class StockModel
{
    const REASONS = ['opening', 'sale', 'refund', 'restock', 'adjustment', 'damage', 'return'];

    public static function adjust($tenantId, $productId, $delta, $reason, $note = '', $reference = '', $userName = '')
    {
        $db = Database::connection();
        $stmt = $db->prepare('SELECT id, sku, name, stock, track_stock FROM products WHERE id = ? AND tenant_id = ? FOR UPDATE');
        $stmt->execute([$productId, $tenantId]);
        $product = $stmt->fetch();
        if (!$product) {
            return null;
        }
        // Items that don't track stock (made-to-order food, services) never
        // move, but are still sellable.
        if (!$product['track_stock'] && !in_array($reason, ['opening', 'adjustment', 'restock'], true)) {
            return (float) $product['stock'];
        }

        $after = round((float) $product['stock'] + (float) $delta, 3);
        $db->prepare('UPDATE products SET stock = ? WHERE id = ? AND tenant_id = ?')->execute([$after, $productId, $tenantId]);

        $db->prepare(
            'INSERT INTO stock_movements (tenant_id, product_id, sku, product_name, delta, stock_after, reason, note, reference, user_name, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        )->execute([
            $tenantId, $productId, $product['sku'], $product['name'], $delta, $after,
            in_array($reason, self::REASONS, true) ? $reason : 'adjustment',
            mb_substr((string) $note, 0, 255), (string) $reference, (string) $userName, date('Y-m-d H:i:s'),
        ]);

        return $after;
    }

    public static function movements($tenantId, array $filters = [])
    {
        $where = ['tenant_id = ?'];
        $params = [$tenantId];
        if (!empty($filters['productId'])) {
            $where[] = 'product_id = ?';
            $params[] = $filters['productId'];
        }
        if (!empty($filters['reason'])) {
            $where[] = 'reason = ?';
            $params[] = $filters['reason'];
        }
        $limit = min(500, max(1, (int) ($filters['limit'] ?? 100)));
        $stmt = Database::connection()->prepare(
            'SELECT * FROM stock_movements WHERE ' . implode(' AND ', $where) . " ORDER BY id DESC LIMIT $limit"
        );
        $stmt->execute($params);
        return array_map(function ($row) {
            return [
                'id' => (string) $row['id'],
                'productId' => $row['product_id'] ? (string) $row['product_id'] : null,
                'sku' => $row['sku'],
                'productName' => $row['product_name'],
                'delta' => (float) $row['delta'],
                'stockAfter' => (float) $row['stock_after'],
                'reason' => $row['reason'],
                'note' => $row['note'],
                'reference' => $row['reference'],
                'userName' => $row['user_name'],
                'createdAt' => $row['created_at'],
            ];
        }, $stmt->fetchAll());
    }
}
