<?php
namespace App\Models;

use App\Framework\Database;

class TenantModel
{
    private static function mapRow($row)
    {
        return [
            'id' => (string) $row['id'],
            'name' => $row['name'],
            'region' => $row['region'],
            'timezone' => $row['timezone'],
            'currency' => $row['currency'],
            'status' => $row['status'],
            'createdAt' => $row['created_at'],
        ];
    }

    // For the admin panel's tenant list -- every tenant plus its user
    // accounts, in one call.
    public static function loadAllWithUsers()
    {
        $db = Database::connection();
        $tenants = $db->query('SELECT * FROM tenants ORDER BY created_at DESC, id DESC')->fetchAll();
        if (empty($tenants)) {
            return [];
        }

        $ids = array_column($tenants, 'id');
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $usersStmt = $db->prepare(
            "SELECT id, tenant_id, username, display_name, role, last_login_at
             FROM users WHERE tenant_id IN ($placeholders) ORDER BY id ASC"
        );
        $usersStmt->execute($ids);

        $usersByTenant = [];
        foreach ($usersStmt->fetchAll() as $row) {
            $usersByTenant[$row['tenant_id']][] = [
                'id' => (string) $row['id'],
                'username' => $row['username'],
                'displayName' => $row['display_name'],
                'role' => $row['role'],
                'lastLoginAt' => $row['last_login_at'],
            ];
        }

        return array_map(function ($tenant) use ($usersByTenant) {
            $mapped = self::mapRow($tenant);
            $mapped['users'] = $usersByTenant[$tenant['id']] ?? [];
            return $mapped;
        }, $tenants);
    }

    public static function findById($id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ? self::mapRow($row) : null;
    }

    public static function create(array $payload)
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO tenants (name, region, timezone, currency, status)
             VALUES (:name, :region, :timezone, :currency, "active")'
        );
        $stmt->execute([
            ':name' => $payload['name'],
            ':region' => $payload['region'] ?? '',
            ':timezone' => $payload['timezone'] ?? 'UTC',
            ':currency' => $payload['currency'] ?? 'USD',
        ]);

        return (int) Database::connection()->lastInsertId();
    }

    public static function setStatus($id, $status)
    {
        $stmt = Database::connection()->prepare('UPDATE tenants SET status = ? WHERE id = ?');
        return $stmt->execute([$status, $id]);
    }
}
