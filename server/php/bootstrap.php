<?php
// Shared setup for every API endpoint: autoloading, CORS, JSON error
// handling, session boot, and a tiny router.

foreach (['lib', 'models', 'controllers'] as $dir) {
    foreach (glob(__DIR__ . "/$dir/*.php") as $file) {
        require_once $file;
    }
}

use App\Framework\Auth;
use App\Framework\AdminAuth;
use App\Framework\Request;
use App\Framework\Response;

header('Content-Type: application/json; charset=utf-8');
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');

// Same-origin deployments (frontend and API on one host) need no CORS. For
// split deployments, only allowlisted origins may make credentialed calls.
$config = require __DIR__ . '/config.php';
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($origin !== '' && in_array($origin, $config['allowed_origins'] ?? [], true)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
    header('Access-Control-Allow-Credentials: true');
    header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
    header('Access-Control-Allow-Headers: Content-Type, Accept');
}

set_exception_handler(function ($e) {
    $status = 500;
    $message = 'Something went wrong on the server. Please try again.';
    if ($e instanceof InvalidArgumentException) {
        $status = 400;
        $message = $e->getMessage();
    } elseif ($e instanceof PDOException && ($e->errorInfo[1] ?? 0) == 1062) {
        $status = 409;
        $message = 'That value already exists.';
    } elseif ($e instanceof PDOException && ($e->errorInfo[1] ?? 0) == 2002) {
        $message = 'Cannot reach the database. Is MySQL/MariaDB running?';
    } else {
        error_log('[simplepos] ' . $e);
    }
    http_response_code($status);
    echo json_encode(['error' => $message]);
    exit;
});

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$scriptName = basename($_SERVER['SCRIPT_FILENAME'] ?? '');
if (in_array($scriptName, ['admin-auth.php', 'admin-tenants.php'], true)) {
    AdminAuth::boot();
    if ($scriptName !== 'admin-auth.php') {
        AdminAuth::requireAuth();
    }
} else {
    Auth::boot();
    if (!in_array($scriptName, ['auth.php'], true)) {
        Auth::requireAuth();
    }
}

// ---- helpers used by api/*.php ----

function request()
{
    static $request = null;
    return $request ?: ($request = Request::capture());
}

function respond($data, $status = 200)
{
    (new Response())->json($data, $status);
}

function fail($message, $status = 400)
{
    respond(['error' => $message], $status);
}

function q($key, $default = null)
{
    $value = request()->query[$key] ?? $default;
    return is_string($value) ? trim($value) : $value;
}

function body()
{
    return request()->body;
}

function currentUser()
{
    return Auth::user();
}

// Dispatches to the handler for the current HTTP method.
function route(array $handlers)
{
    $method = request()->method;
    if (!isset($handlers[$method])) {
        fail('Method not allowed', 405);
    }
    $handlers[$method]();
}

function validDate($value)
{
    return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value);
}
