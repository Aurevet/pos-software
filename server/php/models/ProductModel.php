<?php
namespace App\Models;

use App\Framework\Database;

class ProductModel
{
    private static function mapRow($row)
    {
        if (!$row) {
            return null;
        }

        return [
            'id' => (string) $row['id'],
            'sku' => $row['sku'],
            'name' => $row['name'],
            'category' => $row['category'],
            'description' => $row['description'],
            'price' => (float) $row['price'],
            'cost' => (float) $row['cost'],
            'stock' => (int) $row['stock'],
            'minStock' => (int) $row['min_stock'],
            'tax' => (float) $row['tax'],
            'barcode' => $row['barcode'],
            'unit' => $row['unit'],
            'active' => (bool) $row['active'],
            'createdAt' => $row['created_at'],
        ];
    }

    public static function loadAll($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM products WHERE tenant_id = ? ORDER BY created_at DESC, id DESC');
        $stmt->execute([$tenantId]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function findById($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ? LIMIT 1');
        $stmt->execute([$id, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    public static function findBySku($tenantId, $sku)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM products WHERE sku = ? AND tenant_id = ? LIMIT 1');
        $stmt->execute([$sku, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    public static function create($tenantId, array $payload)
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO products (tenant_id, sku, name, category, description, price, cost, stock, min_stock, tax, barcode, unit, active)
             VALUES (:tenantId, :sku, :name, :category, :description, :price, :cost, :stock, :minStock, :tax, :barcode, :unit, :active)'
        );

        $stmt->execute([
            ':tenantId' => $tenantId,
            ':sku' => $payload['sku'],
            ':name' => $payload['name'],
            ':category' => $payload['category'] ?? '',
            ':description' => $payload['description'] ?? '',
            ':price' => $payload['price'] ?? 0,
            ':cost' => $payload['cost'] ?? 0,
            ':stock' => $payload['stock'] ?? 0,
            ':minStock' => $payload['minStock'] ?? 0,
            ':tax' => $payload['tax'] ?? 0,
            ':barcode' => $payload['barcode'] ?? '',
            ':unit' => $payload['unit'] ?? 'piece',
            ':active' => isset($payload['active']) ? (int) (bool) $payload['active'] : 1,
        ]);

        return self::findBySku($tenantId, $payload['sku']);
    }

    public static function update($tenantId, $id, array $payload)
    {
        if (!self::findById($tenantId, $id)) {
            return null;
        }

        $columnMap = [
            'name' => 'name',
            'category' => 'category',
            'description' => 'description',
            'price' => 'price',
            'cost' => 'cost',
            'stock' => 'stock',
            'minStock' => 'min_stock',
            'tax' => 'tax',
            'barcode' => 'barcode',
            'unit' => 'unit',
        ];

        $sets = [];
        $params = [':id' => $id, ':tenantId' => $tenantId];
        foreach ($columnMap as $payloadKey => $column) {
            if (array_key_exists($payloadKey, $payload)) {
                $sets[] = "$column = :$payloadKey";
                $params[":$payloadKey"] = $payload[$payloadKey];
            }
        }
        if (array_key_exists('active', $payload)) {
            $sets[] = 'active = :active';
            $params[':active'] = (int) (bool) $payload['active'];
        }

        if (!empty($sets)) {
            $sql = 'UPDATE products SET ' . implode(', ', $sets) . ' WHERE id = :id AND tenant_id = :tenantId';
            $stmt = Database::connection()->prepare($sql);
            $stmt->execute($params);
        }

        return self::findById($tenantId, $id);
    }

    public static function delete($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('DELETE FROM products WHERE id = ? AND tenant_id = ?');
        return $stmt->execute([$id, $tenantId]);
    }

    public static function decreaseStock($tenantId, array $items)
    {
        $stmt = Database::connection()->prepare(
            'UPDATE products SET stock = GREATEST(0, stock - :qty) WHERE sku = :sku AND tenant_id = :tenantId'
        );

        foreach ($items as $item) {
            $sku = $item['sku'] ?? null;
            $qty = max(0, intval($item['quantity'] ?? 0));
            if (!$sku || $qty <= 0) {
                continue;
            }
            $stmt->execute([':qty' => $qty, ':sku' => $sku, ':tenantId' => $tenantId]);
        }
    }
}
