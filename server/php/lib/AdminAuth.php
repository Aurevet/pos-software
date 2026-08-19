<?php
namespace App\Framework;

use App\Models\PlatformAdminModel;

// Auth for the SaaS operator's admin panel (admin/*.html). Deliberately a
// separate session/cookie from the tenant-facing Auth class -- a platform
// admin isn't part of any tenant, and the two must never be able to be
// confused with each other.
class AdminAuth
{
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
        session_name('simplepos_admin_session');
        session_start();
    }

    public static function attempt($username, $password)
    {
        $admin = PlatformAdminModel::findByUsername($username);
        if (!$admin || !password_verify($password, $admin['passwordHash'])) {
            return null;
        }

        session_regenerate_id(true);
        $_SESSION['admin_id'] = $admin['id'];
        $_SESSION['admin_username'] = $admin['username'];
        $_SESSION['admin_display_name'] = $admin['displayName'];

        PlatformAdminModel::touchLastLogin($admin['id']);
        return self::admin();
    }

    public static function check()
    {
        return isset($_SESSION['admin_id']);
    }

    public static function admin()
    {
        if (!self::check()) {
            return null;
        }
        return [
            'id' => (string) $_SESSION['admin_id'],
            'username' => $_SESSION['admin_username'],
            'name' => $_SESSION['admin_display_name'],
        ];
    }

    public static function requireAuth()
    {
        if (!self::check()) {
            (new Response())->json(['error' => 'Unauthorized'], 401);
        }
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
