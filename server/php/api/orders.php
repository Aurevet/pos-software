<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\OpenOrderModel;

$tenantId = Auth::tenantId();

route([
    'GET' => function () use ($tenantId) {
        respond(OpenOrderModel::loadAll($tenantId));
    },
    // PUT ?key=table:Table 1   {label, data}
    'PUT' => function () use ($tenantId) {
        $key = (string) q('key', '');
        if (!preg_match('/^(table|hold):.{1,90}$/u', $key)) {
            fail('Invalid order key');
        }
        $p = body();
        respond(OpenOrderModel::save($tenantId, $key, (string) ($p['label'] ?? ''), $p['data'] ?? [], Auth::displayName()));
    },
    'DELETE' => function () use ($tenantId) {
        OpenOrderModel::delete($tenantId, (string) q('key', ''));
        respond(['ok' => true]);
    },
]);
