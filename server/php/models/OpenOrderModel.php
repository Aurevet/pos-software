<?php
namespace App\Models;

use App\Framework\Database;

// Held bills and running table tabs. Stored server-side so a tab opened on
// one till can be settled from another.
class OpenOrderModel
{
    private static function mapRow($row)
    {
        return [
            'key' => $row['order_key'],
            'label' => $row['label'],
            'data' => json_decode($row['data'], true) ?: new \stdClass(),
            'userName' => $row['user_name'],
            'createdAt' => $row['created_at'],
            'updatedAt' => $row['updated_at'],
        ];
    }

    public static function loadAll($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM open_orders WHERE tenant_id = ? ORDER BY updated_at DESC');
        $stmt->execute([$tenantId]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function save($tenantId, $key, $label, $data, $userName)
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO open_orders (tenant_id, order_key, label, data, user_name) VALUES (?, ?, ?, ?, ?)
             ON DUPLICATE KEY UPDATE label = VALUES(label), data = VALUES(data), user_name = VALUES(user_name)'
        );
        $stmt->execute([$tenantId, $key, mb_substr($label, 0, 255), json_encode($data), $userName]);

        $stmt = Database::connection()->prepare('SELECT * FROM open_orders WHERE tenant_id = ? AND order_key = ?');
        $stmt->execute([$tenantId, $key]);
        return self::mapRow($stmt->fetch());
    }

    public static function delete($tenantId, $key)
    {
        return Database::connection()->prepare('DELETE FROM open_orders WHERE tenant_id = ? AND order_key = ?')->execute([$tenantId, $key]);
    }
}
