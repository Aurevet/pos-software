<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\ListModel;

$tenantId = Auth::tenantId();
$list = q('list');
if (!$list || !ListModel::isKnown($list)) {
    fail('Unknown or missing list name');
}

route([
    'GET' => function () use ($tenantId, $list) {
        respond(ListModel::loadAll($tenantId, $list));
    },
    'POST' => function () use ($tenantId, $list) {
        Auth::requireRole('admin');
        $p = body();
        $name = trim($p['name'] ?? '');
        if ($name === '') {
            fail('Name is required');
        }
        if ($list === 'categories') {
            // Products reference categories by slug; the label is what people see.
            $p['label'] = trim($p['label'] ?? '') ?: $name;
            $p['name'] = trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($name)), '-') ?: 'category';
        }
        if (ListModel::exists($tenantId, $list, $p['name'])) {
            fail('"' . $name . '" already exists', 409);
        }
        respond(ListModel::create($tenantId, $list, $p), 201);
    },
    'PUT' => function () use ($tenantId, $list) {
        Auth::requireRole('admin');
        $p = body();
        if ($list === 'categories') {
            unset($p['name']);
        } elseif (isset($p['name']) && ListModel::exists($tenantId, $list, trim($p['name']), q('id'))) {
            fail('"' . trim($p['name']) . '" already exists', 409);
        }
        $item = ListModel::update($tenantId, $list, q('id'), $p);
        $item ? respond($item) : fail('Item not found', 404);
    },
    'DELETE' => function () use ($tenantId, $list) {
        Auth::requireRole('admin');
        ListModel::delete($tenantId, $list, q('id'));
        respond(['ok' => true]);
    },
]);
