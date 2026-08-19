<?php
namespace App\Framework;

use App\Models\UserModel;

class Auth
{
    // Starts the session. Must run after CORS headers are sent (cookies are
    // part of the response) and before anything reads/writes $_SESSION.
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
    }

    public static function attempt($username, $password)
    {
        $user = UserModel::findByUsername($username);
        if (!$user || !password_verify($password, $user['passwordHash'])) {
            return null;
        }
        if ($user['tenantStatus'] !== 'active') {
            return null;
        }

        session_regenerate_id(true);
        $_SESSION['user_id'] = $user['id'];
        $_SESSION['tenant_id'] = $user['tenantId'];
        $_SESSION['username'] = $user['username'];
        $_SESSION['display_name'] = $user['displayName'];
        $_SESSION['role'] = $user['role'];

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
