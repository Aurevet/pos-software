<?php
namespace App\Controllers;

use App\Framework\AdminAuth;
use App\Framework\Request;
use App\Framework\Response;
use App\Models\PlatformAdminModel;

class AdminAuthController
{
    public function me(Request $request, Response $response)
    {
        $response->json([
            'admin' => AdminAuth::admin(),
            'needsSetup' => !PlatformAdminModel::exists(),
        ]);
    }

    // One-time: creates the first (and only, via this endpoint) platform
    // admin account. Refuses once any admin already exists.
    public function setup(Request $request, Response $response)
    {
        if (PlatformAdminModel::exists()) {
            $response->json(['error' => 'Setup has already been completed'], 403);
        }

        $username = trim($request->body['username'] ?? '');
        $password = (string) ($request->body['password'] ?? '');
        if ($username === '' || strlen($password) < 8) {
            $response->json(['error' => 'Username and a password of at least 8 characters are required'], 400);
        }

        PlatformAdminModel::create([
            'username' => $username,
            'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
            'displayName' => trim($request->body['displayName'] ?? '') ?: $username,
        ]);

        $response->json(['admin' => AdminAuth::attempt($username, $password)]);
    }

    public function login(Request $request, Response $response)
    {
        $username = trim($request->body['username'] ?? '');
        $password = (string) ($request->body['password'] ?? '');
        if ($username === '' || $password === '') {
            $response->json(['error' => 'Invalid username or password'], 401);
        }

        $admin = AdminAuth::attempt($username, $password);
        if (!$admin) {
            usleep(600000); // slow down password guessing
            $response->json(['error' => 'Invalid username or password'], 401);
        }

        $response->json(['admin' => $admin]);
    }

    public function logout(Request $request, Response $response)
    {
        AdminAuth::logout();
        $response->json(['ok' => true]);
    }
}
