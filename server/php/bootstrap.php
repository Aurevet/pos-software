<?php
require_once __DIR__ . '/lib/Request.php';
require_once __DIR__ . '/lib/Response.php';
require_once __DIR__ . '/lib/Database.php';
require_once __DIR__ . '/lib/Auth.php';
require_once __DIR__ . '/lib/AdminAuth.php';
require_once __DIR__ . '/models/ProductModel.php';
require_once __DIR__ . '/models/SaleModel.php';
require_once __DIR__ . '/models/ListModel.php';
require_once __DIR__ . '/models/UserModel.php';
require_once __DIR__ . '/models/TenantModel.php';
require_once __DIR__ . '/models/PlatformAdminModel.php';
require_once __DIR__ . '/controllers/ProductController.php';
require_once __DIR__ . '/controllers/SalesController.php';
require_once __DIR__ . '/controllers/ListController.php';
require_once __DIR__ . '/controllers/AuthController.php';
require_once __DIR__ . '/controllers/AdminAuthController.php';
require_once __DIR__ . '/controllers/AdminTenantController.php';

use App\Framework\Auth;
use App\Framework\AdminAuth;

header('Content-Type: application/json');

// A wildcard origin can't be combined with credentialed (cookie-based)
// requests, so only echo back the origin if it's explicitly allowlisted in
// config.php / config.local.php.
$config = require __DIR__ . '/config.php';
$origin = $_SERVER['HTTP_ORIGIN'] ?? '';
if (in_array($origin, $config['allowed_origins'] ?? [], true)) {
    header("Access-Control-Allow-Origin: $origin");
    header('Vary: Origin');
}
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept');

// Surface DB/connection errors as JSON instead of a raw PHP error page, so the
// frontend's fetch() can parse the response instead of failing on invalid JSON.
set_exception_handler(function ($exception) {
    http_response_code(500);
    header('Content-Type: application/json');
    echo json_encode(['error' => $exception->getMessage()]);
    exit;
});

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

// The admin panel (admin/*.html) is a completely separate auth domain from
// tenant users -- its own session/cookie (AdminAuth), never the tenant Auth
// session -- so only one of the two boots per request, based on which
// endpoint is being called.
$scriptName = basename($_SERVER['SCRIPT_FILENAME'] ?? '');
$adminEndpoints = ['admin-auth.php', 'admin-tenants.php'];

if (in_array($scriptName, $adminEndpoints, true)) {
    AdminAuth::boot();
    // admin-auth.php handles setup/login while logged out by design; every
    // other admin endpoint requires an admin session.
    if ($scriptName !== 'admin-auth.php') {
        AdminAuth::requireAuth();
    }
} else {
    Auth::boot();
    // Every tenant resource endpoint requires a logged-in session except
    // auth.php itself (login must be reachable while logged out; logout/me
    // are safe to call either way and check the session internally).
    $publicTenantEndpoints = ['auth.php'];
    if (!in_array($scriptName, $publicTenantEndpoints, true)) {
        Auth::requireAuth();
    }
}
