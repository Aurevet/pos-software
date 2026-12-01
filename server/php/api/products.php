<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Framework\Database;
use App\Models\ProductModel;
use App\Models\StockModel;

$tenantId = Auth::tenantId();

function validateProduct(array $p, $tenantId, $exceptId = 0)
{
    if (isset($p['name']) && trim($p['name']) === '') {
        fail('Product name is required');
    }
    if (isset($p['price']) && (!is_numeric($p['price']) || $p['price'] < 0)) {
        fail('Price must be zero or more');
    }
    if (!empty($p['sku']) && ProductModel::skuExists($tenantId, trim($p['sku']), $exceptId)) {
        fail('Another product already uses SKU "' . trim($p['sku']) . '"', 409);
    }
}

route([
    'GET' => function () use ($tenantId) {
        respond(ProductModel::loadAll($tenantId));
    },
    'POST' => function () use ($tenantId) {
        Auth::requireRole('manager');
        $p = body();
        // POST ?action=adjust  {id, delta | count, reason, note}
        if (q('action') === 'adjust') {
            $product = ProductModel::findById($tenantId, $p['id'] ?? 0);
            if (!$product) {
                fail('Product not found', 404);
            }
            // "count" = physical stock count (sets the absolute level);
            // "delta" = add/remove a quantity.
            $delta = isset($p['count']) && $p['count'] !== ''
                ? (float) $p['count'] - $product['stock']
                : (float) ($p['delta'] ?? 0);
            if ($delta == 0) {
                respond($product);
            }
            $db = Database::connection();
            $db->beginTransaction();
            StockModel::adjust($tenantId, $product['id'], $delta, $p['reason'] ?? 'adjustment', $p['note'] ?? '', '', Auth::displayName());
            $db->commit();
            respond(ProductModel::findById($tenantId, $product['id']));
        }
        if (empty($p['name'])) {
            fail('Product name is required');
        }
        validateProduct($p, $tenantId);
        respond(ProductModel::create($tenantId, $p, Auth::displayName()), 201);
    },
    'PUT' => function () use ($tenantId) {
        Auth::requireRole('manager');
        $id = q('id');
        validateProduct(body(), $tenantId, $id);
        $updated = ProductModel::update($tenantId, $id, body());
        $updated ? respond($updated) : fail('Product not found', 404);
    },
    'DELETE' => function () use ($tenantId) {
        Auth::requireRole('manager');
        ProductModel::delete($tenantId, q('id'));
        respond(['ok' => true]);
    },
]);
