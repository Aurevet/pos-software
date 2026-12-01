<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\StockModel;

Auth::requireRole('manager');

route([
    'GET' => function () {
        respond(StockModel::movements(Auth::tenantId(), [
            'productId' => q('productId'),
            'reason' => q('reason'),
            'limit' => q('limit', 150),
        ]));
    },
]);
