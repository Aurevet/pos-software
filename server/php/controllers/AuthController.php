<?php
namespace App\Controllers;

use App\Framework\Auth;
use App\Framework\Request;
use App\Framework\Response;
use App\Models\ListModel;
use App\Models\SettingsModel;
use App\Models\TenantModel;
use App\Models\UserModel;

class AuthController
{
    // Everything the frontend needs to boot in one round trip.
    private function session()
    {
        $user = Auth::user();
        if (!$user) {
            return ['user' => null];
        }
        return [
            'user' => $user,
            'settings' => SettingsModel::get(Auth::tenantId()),
            'lists' => ListModel::loadEverything(Auth::tenantId()),
        ];
    }

    public function login(Request $request, Response $response)
    {
        $username = trim($request->body['username'] ?? '');
        $password = (string) ($request->body['password'] ?? '');

        if ($username === '' || $password === '' || !Auth::attempt($username, $password)) {
            usleep(600000); // slow down password guessing
            $response->json(['error' => 'Incorrect username or password'], 401);
        }

        $response->json($this->session());
    }

    // Public self-service signup: a new tenant (with starter settings and
    // lists) plus its owner account, then logs them in.
    public function register(Request $request, Response $response)
    {
        $payload = $request->body;
        $businessName = trim($payload['businessName'] ?? '');
        $username = trim($payload['username'] ?? '');
        $password = (string) ($payload['password'] ?? '');
        $displayName = trim($payload['displayName'] ?? '') ?: $username;

        if ($businessName === '' || $username === '' || strlen($password) < 8) {
            $response->json(['error' => 'Business name, username and a password of at least 8 characters are required'], 400);
        }
        if (!preg_match('/^[A-Za-z0-9._@+-]{3,64}$/', $username)) {
            $response->json(['error' => 'Username must be 3-64 characters: letters, numbers and . _ - @ + (no spaces)'], 400);
        }
        if (UserModel::findByUsername($username)) {
            $response->json(['error' => "The username '$username' is already taken"], 409);
        }

        $tenantId = TenantModel::create([
            'name' => $businessName,
            'currency' => $payload['currency'] ?? 'USD',
            'timezone' => $payload['timezone'] ?? 'UTC',
        ]);
        UserModel::create($tenantId, [
            'username' => $username,
            'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
            'displayName' => $displayName,
            'role' => 'admin',
        ]);

        Auth::attempt($username, $password);
        $response->json($this->session(), 201);
    }

    public function changePassword(Request $request, Response $response)
    {
        Auth::requireAuth();
        $current = (string) ($request->body['currentPassword'] ?? '');
        $next = (string) ($request->body['newPassword'] ?? '');
        $user = UserModel::findByUsername(Auth::user()['username']);
        if (!$user || !password_verify($current, $user['passwordHash'])) {
            $response->json(['error' => 'Your current password is incorrect'], 400);
        }
        if (strlen($next) < 8) {
            $response->json(['error' => 'New password must be at least 8 characters'], 400);
        }
        UserModel::updateForTenant(Auth::tenantId(), Auth::userId(), ['password' => $next]);
        $response->json(['ok' => true]);
    }

    public function logout(Request $request, Response $response)
    {
        Auth::logout();
        $response->json(['ok' => true]);
    }

    public function me(Request $request, Response $response)
    {
        $response->json($this->session());
    }
}
