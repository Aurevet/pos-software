<?php
namespace App\Controllers;

use App\Framework\Auth;
use App\Framework\Request;
use App\Framework\Response;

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
