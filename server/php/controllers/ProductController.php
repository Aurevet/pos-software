<?php
namespace App\Controllers;

use App\Framework\Request;
use App\Framework\Response;
use App\Models\ProductModel;

class ProductController
{
    public function index(Request $request, Response $response)
    {
        $products = ProductModel::loadAll();
        $response->json($products);
    }

    public function store(Request $request, Response $response)
    {
        $payload = $request->body;
        if (empty($payload['sku']) || empty($payload['name'])) {
            $response->json(['error' => 'sku and name are required'], 400);
        }

        $product = ProductModel::create($payload);
        $response->json($product, 201);
    }

    public function update(Request $request, Response $response)
    {
        $id = $request->query['id'] ?? null;
        if (!$id) {
            $response->json(['error' => 'missing id'], 400);
        }

        $updated = ProductModel::update($id, $request->body);
        if (!$updated) {
            $response->json(['error' => 'product not found'], 404);
        }

        $response->json($updated);
    }

    public function destroy(Request $request, Response $response)
    {
        $id = $request->query['id'] ?? null;
        if (!$id) {
            $response->json(['error' => 'missing id'], 400);
        }

        ProductModel::delete($id);
        $response->json(['ok' => true]);
    }
}
