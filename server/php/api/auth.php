<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Response;
use App\Controllers\AuthController;

$controller = new AuthController();
$response = new Response();

route([
    'GET' => function () use ($controller, $response) {
        $controller->me(request(), $response);
    },
    'POST' => function () use ($controller, $response) {
        $action = body()['action'] ?? 'login';
        $map = ['login' => 'login', 'register' => 'register', 'logout' => 'logout', 'changePassword' => 'changePassword'];
        if (!isset($map[$action])) {
            fail('Unknown action');
        }
        $controller->{$map[$action]}(request(), $response);
    },
]);
