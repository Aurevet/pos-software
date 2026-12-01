<?php
namespace App\Models;

use App\Framework\Database;

class CustomerModel
{
    public static function mapRow($row)
    {
        if (!$row) {
            return null;
        }
        return [
            'id' => (string) $row['id'],
            'name' => $row['name'],
            'phone' => $row['phone'] ?? '',
            'email' => $row['email'] ?? '',
            'address' => $row['address'] ?? '',
            'notes' => $row['notes'] ?? '',
            'loyaltyPoints' => (int) $row['loyalty_points'],
            'totalSpent' => (float) $row['total_spent'],
            'visits' => (int) $row['visits'],
            'lastVisitAt' => $row['last_visit_at'],
            'createdAt' => $row['created_at'],
        ];
    }

    public static function loadAll($tenantId, $query = '')
    {
        $sql = 'SELECT * FROM customers WHERE tenant_id = ?';
        $params = [$tenantId];
        if ($query !== '') {
            $sql .= ' AND (name LIKE ? OR phone LIKE ? OR email LIKE ?)';
            $like = '%' . $query . '%';
            array_push($params, $like, $like, $like);
        }
        $sql .= ' ORDER BY COALESCE(last_visit_at, created_at) DESC LIMIT 1000';
        $stmt = Database::connection()->prepare($sql);
        $stmt->execute($params);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function findById($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM customers WHERE id = ? AND tenant_id = ?');
        $stmt->execute([$id, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    public static function findByPhone($tenantId, $phone)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM customers WHERE phone = ? AND tenant_id = ?');
        $stmt->execute([$phone, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    private static function clean(array $payload)
    {
        $phone = preg_replace('/[^0-9+]/', '', (string) ($payload['phone'] ?? ''));
        return [
            'name' => trim(mb_substr((string) ($payload['name'] ?? ''), 0, 255)),
            'phone' => $phone !== '' ? $phone : null,
            'email' => trim((string) ($payload['email'] ?? '')) ?: null,
            'address' => trim((string) ($payload['address'] ?? '')) ?: null,
            'notes' => trim((string) ($payload['notes'] ?? '')) ?: null,
        ];
    }

    public static function create($tenantId, array $payload)
    {
        $data = self::clean($payload);
        $db = Database::connection();
        $db->prepare(
            'INSERT INTO customers (tenant_id, name, phone, email, address, notes) VALUES (?, ?, ?, ?, ?, ?)'
        )->execute([$tenantId, $data['name'], $data['phone'], $data['email'], $data['address'], $data['notes']]);
        return self::findById($tenantId, $db->lastInsertId());
    }

    public static function update($tenantId, $id, array $payload)
    {
        $current = self::findById($tenantId, $id);
        if (!$current) {
            return null;
        }
        $data = self::clean(array_merge($current, $payload));
        Database::connection()->prepare(
            'UPDATE customers SET name = ?, phone = ?, email = ?, address = ?, notes = ? WHERE id = ? AND tenant_id = ?'
        )->execute([$data['name'], $data['phone'], $data['email'], $data['address'], $data['notes'], $id, $tenantId]);
        return self::findById($tenantId, $id);
    }

    public static function delete($tenantId, $id)
    {
        return Database::connection()->prepare('DELETE FROM customers WHERE id = ? AND tenant_id = ?')->execute([$id, $tenantId]);
    }

    // Applies (or, with $sign = -1, reverses) a sale's effect on the
    // customer's lifetime stats.
    public static function recordSale($tenantId, $id, $total, $points, $sign = 1)
    {
        $sql = $sign > 0
            ? 'UPDATE customers SET visits = visits + 1, total_spent = total_spent + ?, loyalty_points = loyalty_points + ?, last_visit_at = ? WHERE id = ? AND tenant_id = ?'
            : 'UPDATE customers SET visits = GREATEST(0, visits - 1), total_spent = GREATEST(0, total_spent - ?), loyalty_points = GREATEST(0, loyalty_points - ?) WHERE id = ? AND tenant_id = ?';
        $params = $sign > 0
            ? [$total, $points, date('Y-m-d H:i:s'), $id, $tenantId]
            : [$total, $points, $id, $tenantId];
        Database::connection()->prepare($sql)->execute($params);
    }
}
