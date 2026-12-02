<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\UserModel;

Auth::requireRole('admin');
$tenantId = Auth::tenantId();

route([
    'GET' => function () use ($tenantId) {
        respond(UserModel::listForTenant($tenantId));
    },
    'POST' => function () use ($tenantId) {
        $p = body();
        $username = trim($p['username'] ?? '');
        if (!preg_match('/^[A-Za-z0-9._@+-]{3,64}$/', $username)) {
            fail('Username must be 3-64 characters: letters, numbers and . _ - @ + (no spaces)');
        }
        if (strlen((string) ($p['password'] ?? '')) < 6) {
            fail('Password must be at least 6 characters');
        }
        if (UserModel::findByUsername($username)) {
            fail('The username "' . $username . '" is already taken', 409);
        }
        $id = UserModel::create($tenantId, [
            'username' => $username,
            'passwordHash' => password_hash($p['password'], PASSWORD_BCRYPT),
            'displayName' => trim($p['displayName'] ?? '') ?: $username,
            'role' => $p['role'] ?? 'cashier',
        ]);
        respond(UserModel::findForTenant($tenantId, $id), 201);
    },
    'PUT' => function () use ($tenantId) {
        $id = q('id');
        $p = body();
        $target = UserModel::findForTenant($tenantId, $id);
        if (!$target) {
            fail('User not found', 404);
        }
        if (!empty($p['password']) && strlen($p['password']) < 6) {
            fail('Password must be at least 6 characters');
        }
        if ((string) $id === (string) Auth::userId() && array_key_exists('active', $p) && !$p['active']) {
            fail('You cannot deactivate your own account');
        }
        // Never leave the business without an active owner account.
        $losingAdmin = $target['role'] === 'admin' && $target['active']
            && ((isset($p['role']) && $p['role'] !== 'admin') || (array_key_exists('active', $p) && !$p['active']));
        if ($losingAdmin && UserModel::countActiveAdmins($tenantId) <= 1) {
            fail('Keep at least one active admin account');
        }
        respond(UserModel::updateForTenant($tenantId, $id, $p));
    },
]);
