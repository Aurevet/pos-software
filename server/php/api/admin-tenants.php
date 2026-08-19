<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Request;
use App\Framework\Response;
use App\Controllers\AdminTenantController;

$request = Request::capture();
$response = new Response();
$controller = new AdminTenantController();

switch ($request->method) {
    case 'GET':
        $controller->index($request, $response);
        break;
    case 'POST':
        $controller->store($request, $response);
        break;
    case 'PUT':
        $controller->updateStatus($request, $response);
        break;
    default:
        $response->json(['error' => 'method not allowed'], 405);
}
