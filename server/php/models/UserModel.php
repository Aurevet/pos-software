<?php
namespace App\Models;

use App\Framework\Database;

class UserModel
{
    const ROLES = ['admin', 'manager', 'cashier'];

    private static function mapRow($row)
    {
        if (!$row) {
            return null;
        }

        return [
            'id' => (string) $row['id'],
            'tenantId' => (string) $row['tenant_id'],
            'username' => $row['username'],
            'passwordHash' => $row['password_hash'],
            'displayName' => $row['display_name'],
            'role' => $row['role'],
            'active' => (bool) $row['active'],
            'tenantStatus' => $row['tenant_status'] ?? null,
        ];
    }

    // Public shape (no password hash) for the staff management screen.
    private static function mapPublic($row)
    {
        return [
            'id' => (string) $row['id'],
            'username' => $row['username'],
            'displayName' => $row['display_name'],
            'role' => $row['role'],
            'active' => (bool) $row['active'],
            'lastLoginAt' => $row['last_login_at'],
            'createdAt' => $row['created_at'],
        ];
    }

    // Intentionally NOT tenant-scoped: the pre-auth lookup that discovers
    // which tenant a (globally unique) username belongs to.
    public static function findByUsername($username)
    {
        $stmt = Database::connection()->prepare(
            'SELECT users.*, tenants.status AS tenant_status
             FROM users
             JOIN tenants ON tenants.id = users.tenant_id
             WHERE users.username = ?
             LIMIT 1'
        );
        $stmt->execute([$username]);
        return self::mapRow($stmt->fetch());
    }

    public static function touchLastLogin($userId)
    {
        $stmt = Database::connection()->prepare('UPDATE users SET last_login_at = NOW() WHERE id = ?');
        $stmt->execute([$userId]);
    }

    public static function create($tenantId, array $payload)
    {
        $role = in_array($payload['role'] ?? 'admin', self::ROLES, true) ? $payload['role'] : 'cashier';
        $stmt = Database::connection()->prepare(
            'INSERT INTO users (tenant_id, username, password_hash, display_name, role)
             VALUES (:tenantId, :username, :passwordHash, :displayName, :role)'
        );
        $stmt->execute([
            ':tenantId' => $tenantId,
            ':username' => $payload['username'],
            ':passwordHash' => $payload['passwordHash'],
            ':displayName' => $payload['displayName'] ?? $payload['username'],
            ':role' => $role,
        ]);

        return (int) Database::connection()->lastInsertId();
    }

    public static function listForTenant($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM users WHERE tenant_id = ? ORDER BY active DESC, id ASC');
        $stmt->execute([$tenantId]);
        return array_map([self::class, 'mapPublic'], $stmt->fetchAll());
    }

    public static function findForTenant($tenantId, $id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM users WHERE tenant_id = ? AND id = ?');
        $stmt->execute([$tenantId, $id]);
        $row = $stmt->fetch();
        return $row ? self::mapPublic($row) : null;
    }

    public static function countActiveAdmins($tenantId)
    {
        $stmt = Database::connection()->prepare("SELECT COUNT(*) FROM users WHERE tenant_id = ? AND role = 'admin' AND active = 1");
        $stmt->execute([$tenantId]);
        return (int) $stmt->fetchColumn();
    }

    public static function updateForTenant($tenantId, $id, array $payload)
    {
        $sets = [];
        $params = [];
        if (isset($payload['displayName'])) {
            $sets[] = 'display_name = ?';
            $params[] = trim($payload['displayName']);
        }
        if (isset($payload['role']) && in_array($payload['role'], self::ROLES, true)) {
            $sets[] = 'role = ?';
            $params[] = $payload['role'];
        }
        if (array_key_exists('active', $payload)) {
            $sets[] = 'active = ?';
            $params[] = (int) (bool) $payload['active'];
        }
        if (!empty($payload['password'])) {
            $sets[] = 'password_hash = ?';
            $params[] = password_hash($payload['password'], PASSWORD_BCRYPT);
        }
        if ($sets) {
            $params[] = $tenantId;
            $params[] = $id;
            Database::connection()
                ->prepare('UPDATE users SET ' . implode(', ', $sets) . ' WHERE tenant_id = ? AND id = ?')
                ->execute($params);
        }
        return self::findForTenant($tenantId, $id);
    }
}
