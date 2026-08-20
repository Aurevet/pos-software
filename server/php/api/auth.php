<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Request;
use App\Framework\Response;
use App\Controllers\AuthController;

$request = Request::capture();
$response = new Response();
$controller = new AuthController();

switch ($request->method) {
    case 'GET':
        $controller->me($request, $response);
        break;
    case 'POST':
        $action = $request->body['action'] ?? 'login';
        if ($action === 'login') {
            $controller->login($request, $response);
        } elseif ($action === 'register') {
            $controller->register($request, $response);
        } elseif ($action === 'logout') {
            $controller->logout($request, $response);
        } else {
            $response->json(['error' => 'unknown action'], 400);
        }
        break;
    default:
        $response->json(['error' => 'method not allowed'], 405);
}
