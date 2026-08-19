<?php
namespace App\Controllers;

use App\Framework\Auth;
use App\Framework\Request;
use App\Framework\Response;
use App\Models\ListModel;

class ListController
{
    private function resolveListName(Request $request, Response $response)
    {
        $name = $request->query['list'] ?? null;
        if (!$name || !ListModel::isKnown($name)) {
            $response->json(['error' => 'unknown or missing list name'], 400);
        }
        return $name;
    }

    public function index(Request $request, Response $response)
    {
        $name = $this->resolveListName($request, $response);
        $response->json(ListModel::loadAll(Auth::tenantId(), $name));
    }

    public function store(Request $request, Response $response)
    {
        $name = $this->resolveListName($request, $response);
        $payload = $request->body;
        if (empty($payload['name'])) {
            $response->json(['error' => 'name is required'], 400);
        }

        $item = ListModel::create(Auth::tenantId(), $name, $payload);
        $response->json($item, 201);
    }

    public function update(Request $request, Response $response)
    {
        $name = $this->resolveListName($request, $response);
        $id = $request->query['id'] ?? null;
        if (!$id) {
            $response->json(['error' => 'missing id'], 400);
        }

        $updated = ListModel::update(Auth::tenantId(), $name, $id, $request->body);
        if (!$updated) {
            $response->json(['error' => 'item not found'], 404);
        }

        $response->json($updated);
    }

    public function destroy(Request $request, Response $response)
    {
        $name = $this->resolveListName($request, $response);
        $id = $request->query['id'] ?? null;
        if (!$id) {
            $response->json(['error' => 'missing id'], 400);
        }

        ListModel::delete(Auth::tenantId(), $name, $id);
        $response->json(['ok' => true]);
    }
}
