<?php
namespace App\Models;

use App\Framework\Database;

class PlatformAdminModel
{
    private static function mapRow($row)
    {
        if (!$row) {
            return null;
        }

        return [
            'id' => (string) $row['id'],
            'username' => $row['username'],
            'passwordHash' => $row['password_hash'],
            'displayName' => $row['display_name'],
        ];
    }

    // Whether any platform admin has ever been created -- used to lock the
    // one-time setup page after the first one exists.
    public static function exists()
    {
        $row = Database::connection()->query('SELECT COUNT(*) AS c FROM platform_admins')->fetch();
        return ((int) $row['c']) > 0;
    }

    public static function findByUsername($username)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM platform_admins WHERE username = ? LIMIT 1');
        $stmt->execute([$username]);
        return self::mapRow($stmt->fetch());
    }

    public static function create(array $payload)
    {
        $stmt = Database::connection()->prepare(
            'INSERT INTO platform_admins (username, password_hash, display_name)
             VALUES (:username, :passwordHash, :displayName)'
        );
        $stmt->execute([
            ':username' => $payload['username'],
            ':passwordHash' => $payload['passwordHash'],
            ':displayName' => $payload['displayName'] ?? $payload['username'],
        ]);

        return (int) Database::connection()->lastInsertId();
    }

    public static function touchLastLogin($id)
    {
        $stmt = Database::connection()->prepare('UPDATE platform_admins SET last_login_at = NOW() WHERE id = ?');
        $stmt->execute([$id]);
    }
}
