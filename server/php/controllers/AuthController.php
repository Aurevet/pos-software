<?php
namespace App\Controllers;

use App\Framework\Auth;
use App\Framework\Request;
use App\Framework\Response;
use App\Models\TenantModel;
use App\Models\UserModel;

class AuthController
{
    public function login(Request $request, Response $response)
    {
        $username = trim($request->body['username'] ?? '');
        $password = (string) ($request->body['password'] ?? '');

        if ($username === '' || $password === '') {
            $response->json(['error' => 'Invalid username or password'], 401);
        }

        $user = Auth::attempt($username, $password);
        if (!$user) {
            $response->json(['error' => 'Invalid username or password'], 401);
        }

        $response->json(['user' => $user]);
    }

    // Public self-service signup: creates a brand-new tenant plus its first
    // (admin) user in one step, then logs them straight in. This is the only
    // public path that creates a tenant -- everything else (admin panel,
    // create_tenant.php CLI) is operator-provisioned.
    public function register(Request $request, Response $response)
    {
        $payload = $request->body;
        $businessName = trim($payload['businessName'] ?? '');
        $username = trim($payload['username'] ?? '');
        $password = (string) ($payload['password'] ?? '');
        $displayName = trim($payload['displayName'] ?? '') ?: $username;

        if ($businessName === '' || $username === '' || strlen($password) < 8) {
            $response->json(['error' => 'Business name, username, and a password of at least 8 characters are required'], 400);
        }

        if (UserModel::findByUsername($username)) {
            $response->json(['error' => "Username '$username' is already taken"], 409);
        }

        $tenantId = TenantModel::create(['name' => $businessName]);
        UserModel::create($tenantId, [
            'username' => $username,
            'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
            'displayName' => $displayName,
            'role' => 'admin',
        ]);

        $user = Auth::attempt($username, $password);
        $response->json(['user' => $user], 201);
    }

    public function logout(Request $request, Response $response)
    {
        Auth::logout();
        $response->json(['ok' => true]);
    }

    public function me(Request $request, Response $response)
    {
        $response->json(['user' => Auth::user()]);
    }
}
