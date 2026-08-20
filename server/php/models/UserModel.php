<?php
namespace App\Models;

use App\Framework\Database;

class UserModel
{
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
            'tenantStatus' => $row['tenant_status'],
        ];
    }

    // Intentionally NOT scoped by tenant — this is the pre-auth lookup used
    // to discover which tenant a username belongs to (the login form has no
    // tenant selector). Usernames are globally unique, enforced by the
    // users.username UNIQUE constraint and re-checked by the provisioning
    // CLI before insert.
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

    // Used by public self-registration (AuthController::register), the admin
    // panel (AdminTenantController::store), and the provisioning CLI
    // (server/php/scripts/create_tenant.php).
    public static function create($tenantId, array $payload)
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO users (tenant_id, username, password_hash, display_name, role)
             VALUES (:tenantId, :username, :passwordHash, :displayName, :role)'
        );
        $stmt->execute([
            ':tenantId' => $tenantId,
            ':username' => $payload['username'],
            ':passwordHash' => $payload['passwordHash'],
            ':displayName' => $payload['displayName'] ?? $payload['username'],
            ':role' => $payload['role'] ?? 'admin',
        ]);

        return (int) Database::connection()->lastInsertId();
    }
}
