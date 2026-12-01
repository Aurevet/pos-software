<?php
namespace App\Framework;

use App\Models\UserModel;
use App\Models\TenantModel;

// Tenant-facing session auth. Every model call is scoped by
// Auth::tenantId(), which only ever comes from this server-side session.
class Auth
{
    // Role hierarchy: a higher role can do everything a lower one can.
    const ROLE_RANK = ['cashier' => 1, 'manager' => 2, 'admin' => 3];

    public static function boot()
    {
        $secure = !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off';
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => '/',
            'domain' => '',
            'secure' => $secure,
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_name('simplepos_session');
        session_start();

        // Timestamps (sales, stock movements) are written in the tenant's own
        // timezone so "today" in reports means today at the shop.
        if (!empty($_SESSION['timezone'])) {
            @date_default_timezone_set($_SESSION['timezone']);
        }
    }

    public static function attempt($username, $password)
    {
        $user = UserModel::findByUsername($username);
        if (!$user || !password_verify($password, $user['passwordHash'])) {
            return null;
        }
        if ($user['tenantStatus'] !== 'active' || !$user['active']) {
            return null;
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['tenant_id'] = $user['tenantId'];
        $_SESSION['username'] = $user['username'];
        $_SESSION['display_name'] = $user['displayName'];
        $_SESSION['role'] = $user['role'];

        $tenant = TenantModel::findById($user['tenantId']);
        $_SESSION['timezone'] = $tenant['timezone'] ?? 'UTC';
        @date_default_timezone_set($_SESSION['timezone']);

        UserModel::touchLastLogin($user['id']);
        return self::user();
    }

    public static function check()
    {
        return isset($_SESSION['user_id'], $_SESSION['tenant_id']);
    }

    public static function user()
    {
        if (!self::check()) {
            return null;
        }
        return [
            'id' => (string) $_SESSION['user_id'],
            'tenantId' => (string) $_SESSION['tenant_id'],
            'username' => $_SESSION['username'],
            'name' => $_SESSION['display_name'],
            'role' => $_SESSION['role'],
        ];
    }

    public static function tenantId()
    {
        return $_SESSION['tenant_id'] ?? null;
    }

    public static function userId()
    {
        return $_SESSION['user_id'] ?? null;
    }

    public static function displayName()
    {
        return $_SESSION['display_name'] ?? '';
    }

    public static function role()
    {
        return $_SESSION['role'] ?? 'cashier';
    }

    public static function hasRole($minimumRole)
    {
        $have = self::ROLE_RANK[self::role()] ?? 0;
        $need = self::ROLE_RANK[$minimumRole] ?? 99;
        return $have >= $need;
    }

    public static function requireAuth()
    {
        if (!self::check()) {
            (new Response())->json(['error' => 'Unauthorized'], 401);
        }
    }

    public static function requireRole($minimumRole)
    {
        self::requireAuth();
        if (!self::hasRole($minimumRole)) {
            (new Response())->json(['error' => 'You do not have permission to do that'], 403);
        }
    }

    public static function setTimezone($timezone)
    {
        $_SESSION['timezone'] = $timezone;
        @date_default_timezone_set($timezone);
    }

    public static function logout()
    {
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $params = session_get_cookie_params();
            setcookie(
                session_name(),
                '',
                time() - 42000,
                $params['path'],
                $params['domain'],
                $params['secure'],
                $params['httponly']
            );
        }
        session_destroy();
    }
}
