<?php
namespace App\Models;

use App\Framework\Database;

class ProductModel
{
    public static function mapRow($row)
    {
        if (!$row) {
            return null;
        }

        return [
            'id' => (string) $row['id'],
            'sku' => $row['sku'],
            'name' => $row['name'],
            'category' => $row['category'],
            'description' => $row['description'] ?? '',
            'price' => (float) $row['price'],
            'cost' => (float) $row['cost'],
            'stock' => (float) $row['stock'],
            'minStock' => (float) $row['min_stock'],
            'trackStock' => (bool) $row['track_stock'],
            'tax' => (float) $row['tax'],
            'barcode' => $row['barcode'] ?? '',
            'unit' => $row['unit'],
            'active' => (bool) $row['active'],
            'createdAt' => $row['created_at'],
        ];
    }

    public static function loadAll($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM products WHERE tenant_id = ? ORDER BY name ASC');
        $stmt->execute([$tenantId]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function findById($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM products WHERE id = ? AND tenant_id = ? LIMIT 1');
        $stmt->execute([$id, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    public static function skuExists($tenantId, $sku, $exceptId = null)
    {
        $stmt = Database::connection()->prepare('SELECT id FROM products WHERE tenant_id = ? AND sku = ? AND id <> ? LIMIT 1');
        $stmt->execute([$tenantId, $sku, (int) $exceptId]);
        return (bool) $stmt->fetch();
    }

    public static function nextSku($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT COUNT(*) FROM products WHERE tenant_id = ?');
        $stmt->execute([$tenantId]);
        $n = (int) $stmt->fetchColumn() + 1;
        do {
            $sku = 'P' . str_pad((string) $n, 4, '0', STR_PAD_LEFT);
            $n++;
        } while (self::skuExists($tenantId, $sku));
        return $sku;
    }

    public static function create($tenantId, array $payload, $userName = '')
    {
        $db = Database::connection();
        $sku = trim($payload['sku'] ?? '') ?: self::nextSku($tenantId);
        $stmt = $db->prepare(
            'INSERT INTO products (tenant_id, sku, name, category, description, price, cost, stock, min_stock, track_stock, tax, barcode, unit, active)
             VALUES (:tenantId, :sku, :name, :category, :description, :price, :cost, 0, :minStock, :trackStock, :tax, :barcode, :unit, :active)'
        );
        $stmt->execute([
            ':tenantId' => $tenantId,
            ':sku' => $sku,
            ':name' => trim($payload['name']),
            ':category' => $payload['category'] ?? '',
            ':description' => $payload['description'] ?? '',
            ':price' => max(0, (float) ($payload['price'] ?? 0)),
            ':cost' => max(0, (float) ($payload['cost'] ?? 0)),
            ':minStock' => max(0, (float) ($payload['minStock'] ?? 0)),
            ':trackStock' => isset($payload['trackStock']) ? (int) (bool) $payload['trackStock'] : 1,
            ':tax' => max(0, (float) ($payload['tax'] ?? 0)),
            ':barcode' => trim($payload['barcode'] ?? '') ?: null,
            ':unit' => $payload['unit'] ?? 'piece',
            ':active' => isset($payload['active']) ? (int) (bool) $payload['active'] : 1,
        ]);
        $id = (int) $db->lastInsertId();

        $opening = (float) ($payload['stock'] ?? 0);
        if ($opening != 0) {
            StockModel::adjust($tenantId, $id, $opening, 'opening', 'Opening stock', '', $userName);
        }

        return self::findById($tenantId, $id);
    }

    // Stock is deliberately not editable here: every change goes through
    // StockModel::adjust so the movement history stays complete.
    public static function update($tenantId, $id, array $payload)
    {
        if (!self::findById($tenantId, $id)) {
            return null;
        }

        $columnMap = [
            'sku' => 'sku',
            'name' => 'name',
            'category' => 'category',
            'description' => 'description',
            'price' => 'price',
            'cost' => 'cost',
            'minStock' => 'min_stock',
            'tax' => 'tax',
            'barcode' => 'barcode',
            'unit' => 'unit',
        ];

        $sets = [];
        $params = [':id' => $id, ':tenantId' => $tenantId];
        foreach ($columnMap as $key => $column) {
            if (array_key_exists($key, $payload)) {
                $sets[] = "$column = :$key";
                $value = $payload[$key];
                if ($key === 'barcode') {
                    $value = trim((string) $value) ?: null;
                }
                $params[":$key"] = $value;
            }
        }
        foreach (['active' => 'active', 'trackStock' => 'track_stock'] as $key => $column) {
            if (array_key_exists($key, $payload)) {
                $sets[] = "$column = :$key";
                $params[":$key"] = (int) (bool) $payload[$key];
            }
        }

        if ($sets) {
            $sql = 'UPDATE products SET ' . implode(', ', $sets) . ' WHERE id = :id AND tenant_id = :tenantId';
            Database::connection()->prepare($sql)->execute($params);
        }

        return self::findById($tenantId, $id);
    }

    public static function delete($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('DELETE FROM products WHERE id = ? AND tenant_id = ?');
        return $stmt->execute([$id, $tenantId]);
    }
}
