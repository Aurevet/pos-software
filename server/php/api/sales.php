<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\SaleModel;

$tenantId = Auth::tenantId();

route([
    'GET' => function () use ($tenantId) {
        if (q('id')) {
            $sale = SaleModel::find($tenantId, q('id'));
            $sale ? respond($sale) : fail('Sale not found', 404);
        }
        respond(SaleModel::search($tenantId, [
            'from' => validDate(q('from')) ? q('from') : null,
            'to' => validDate(q('to')) ? q('to') : null,
            'q' => q('q'),
            'status' => in_array(q('status'), ['paid', 'refunded'], true) ? q('status') : null,
            'paymentMethod' => q('paymentMethod'),
            'customerId' => q('customerId'),
            'limit' => q('limit', 50),
            'offset' => q('offset', 0),
        ]));
    },
    'POST' => function () use ($tenantId) {
        $p = body();
        if (empty($p['items']) || !is_array($p['items'])) {
            fail('The bill has no items');
        }
        respond(SaleModel::create($tenantId, $p, currentUser()), 201);
    },
    // PUT ?id=X&action=refund  {reason}
    'PUT' => function () use ($tenantId) {
        Auth::requireRole('manager');
        if (q('action') !== 'refund') {
            fail('Unknown action');
        }
        respond(SaleModel::refund($tenantId, q('id'), trim(body()['reason'] ?? ''), currentUser()));
    },
]);
