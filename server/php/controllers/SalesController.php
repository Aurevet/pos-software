<?php
namespace App\Controllers;

use App\Framework\Auth;
use App\Framework\Request;
use App\Framework\Response;
use App\Models\SaleModel;
use App\Models\ProductModel;

class SalesController
{
    public function index(Request $request, Response $response)
    {
        $sales = SaleModel::loadAll(Auth::tenantId());
        $response->json($sales);
    }

    public function store(Request $request, Response $response)
    {
        $payload = $request->body;
        if (empty($payload['items']) || !is_array($payload['items'])) {
            $response->json(['error' => 'items are required'], 400);
        }

        $tenantId = Auth::tenantId();
        $sale = SaleModel::create($tenantId, $payload);
        ProductModel::decreaseStock($tenantId, $payload['items']);
        $response->json($sale, 201);
    }
}
