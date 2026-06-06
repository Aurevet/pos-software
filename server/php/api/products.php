<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Request;
use App\Framework\Response;
use App\Controllers\ProductController;

$request = Request::capture();
$response = new Response();
$controller = new ProductController();

switch ($request->method) {
    case 'GET':
        $controller->index($request, $response);
        break;
    case 'POST':
        $controller->store($request, $response);
        break;
    case 'PUT':
        $controller->update($request, $response);
        break;
    case 'DELETE':
        $controller->destroy($request, $response);
        break;
    default:
        $response->json(['error' => 'method not allowed'], 405);
}
