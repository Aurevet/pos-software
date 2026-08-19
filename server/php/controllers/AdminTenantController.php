<?php
namespace App\Controllers;

use App\Framework\Request;
use App\Framework\Response;
use App\Models\TenantModel;
use App\Models\UserModel;

class AdminTenantController
{
    public function index(Request $request, Response $response)
    {
        $response->json(TenantModel::loadAllWithUsers());
    }

    // Creates a tenant and its first user in one step.
    public function store(Request $request, Response $response)
    {
        $payload = $request->body;
        $name = trim($payload['name'] ?? '');
        $username = trim($payload['username'] ?? '');
        $password = (string) ($payload['password'] ?? '');

        if ($name === '' || $username === '' || strlen($password) < 8) {
            $response->json(['error' => 'Business name, username, and a password of at least 8 characters are required'], 400);
        }

        if (UserModel::findByUsername($username)) {
            $response->json(['error' => "Username '$username' is already taken"], 409);
        }

        $tenantId = TenantModel::create($payload);
        UserModel::create($tenantId, [
            'username' => $username,
            'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
            'displayName' => trim($payload['displayName'] ?? '') ?: $username,
            'role' => 'admin',
        ]);

        $response->json(TenantModel::findById($tenantId), 201);
    }

    public function updateStatus(Request $request, Response $response)
    {
        $id = $request->query['id'] ?? null;
        $status = $request->body['status'] ?? null;
        if (!$id || !in_array($status, ['active', 'suspended'], true)) {
            $response->json(['error' => 'id and a valid status (active|suspended) are required'], 400);
        }

        if (!TenantModel::findById($id)) {
            $response->json(['error' => 'tenant not found'], 404);
        }

        TenantModel::setStatus($id, $status);
        $response->json(TenantModel::findById($id));
    }
}
