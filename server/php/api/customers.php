<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\CustomerModel;

$tenantId = Auth::tenantId();

function checkCustomer(array $p, $tenantId, $exceptId = null)
{
    if (trim($p['name'] ?? '') === '') {
        fail('Customer name is required');
    }
    $phone = preg_replace('/[^0-9+]/', '', (string) ($p['phone'] ?? ''));
    if ($phone !== '') {
        $existing = CustomerModel::findByPhone($tenantId, $phone);
        if ($existing && $existing['id'] !== (string) $exceptId) {
            fail($existing['name'] . ' already uses this phone number', 409);
        }
    }
}

route([
    'GET' => function () use ($tenantId) {
        if (q('id')) {
            $c = CustomerModel::findById($tenantId, q('id'));
            $c ? respond($c) : fail('Customer not found', 404);
        }
        respond(CustomerModel::loadAll($tenantId, (string) q('q', '')));
    },
    'POST' => function () use ($tenantId) {
        checkCustomer(body(), $tenantId);
        respond(CustomerModel::create($tenantId, body()), 201);
    },
    'PUT' => function () use ($tenantId) {
        checkCustomer(body(), $tenantId, q('id'));
        $c = CustomerModel::update($tenantId, q('id'), body());
        $c ? respond($c) : fail('Customer not found', 404);
    },
    'DELETE' => function () use ($tenantId) {
        Auth::requireRole('manager');
        CustomerModel::delete($tenantId, q('id'));
        respond(['ok' => true]);
    },
]);
