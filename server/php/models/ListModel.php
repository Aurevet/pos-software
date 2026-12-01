<?php
namespace App\Models;

use App\Framework\Database;

class ListModel
{
    // Whitelist of manageable list names.
    const KNOWN_LISTS = ['categories', 'tables', 'paymentMethods', 'units'];

    public static function isKnown($name)
    {
        return in_array($name, self::KNOWN_LISTS, true);
    }

    private static function mapRow($row)
    {
        return [
            'id' => (string) $row['id'],
            'name' => $row['name'],
            'label' => $row['label'],
            'type' => $row['type'],
            'color' => $row['color'],
            'sortOrder' => (int) $row['sort_order'],
        ];
    }

    public static function loadAll($tenantId, $listName)
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM custom_lists WHERE list_name = ? AND tenant_id = ? ORDER BY sort_order ASC, id ASC'
        );
        $stmt->execute([$listName, $tenantId]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function loadEverything($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM custom_lists WHERE tenant_id = ? ORDER BY sort_order ASC, id ASC');
        $stmt->execute([$tenantId]);
        $lists = array_fill_keys(self::KNOWN_LISTS, []);
        foreach ($stmt->fetchAll() as $row) {
            if (isset($lists[$row['list_name']])) {
                $lists[$row['list_name']][] = self::mapRow($row);
            }
        }
        return $lists;
    }

    public static function exists($tenantId, $listName, $name, $exceptId = 0)
    {
        $stmt = Database::connection()->prepare('SELECT id FROM custom_lists WHERE tenant_id = ? AND list_name = ? AND name = ? AND id <> ?');
        $stmt->execute([$tenantId, $listName, $name, (int) $exceptId]);
        return (bool) $stmt->fetch();
    }

    public static function create($tenantId, $listName, array $payload)
    {
        $db = Database::connection();
        $max = $db->prepare('SELECT COALESCE(MAX(sort_order), -1) + 1 FROM custom_lists WHERE tenant_id = ? AND list_name = ?');
        $max->execute([$tenantId, $listName]);

        $stmt = $db->prepare(
            'INSERT INTO custom_lists (tenant_id, list_name, name, label, type, color, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            $tenantId, $listName, trim($payload['name']),
            isset($payload['label']) ? trim($payload['label']) : null,
            $payload['type'] ?? null, $payload['color'] ?? null, (int) $max->fetchColumn(),
        ]);

        $id = $db->lastInsertId();
        $stmt = $db->prepare('SELECT * FROM custom_lists WHERE id = ? AND tenant_id = ?');
        $stmt->execute([$id, $tenantId]);
        return self::mapRow($stmt->fetch());
    }

    public static function update($tenantId, $listName, $id, array $payload)
    {
        $db = Database::connection();
        $fields = [];
        $params = [];
        foreach (['name' => 'name', 'label' => 'label', 'type' => 'type', 'color' => 'color', 'sortOrder' => 'sort_order'] as $key => $column) {
            if (array_key_exists($key, $payload)) {
                $fields[] = "$column = ?";
                $params[] = $payload[$key];
            }
        }
        if ($fields) {
            array_push($params, $id, $listName, $tenantId);
            $db->prepare('UPDATE custom_lists SET ' . implode(', ', $fields) . ' WHERE id = ? AND list_name = ? AND tenant_id = ?')
                ->execute($params);
        }

        $stmt = $db->prepare('SELECT * FROM custom_lists WHERE id = ? AND list_name = ? AND tenant_id = ?');
        $stmt->execute([$id, $listName, $tenantId]);
        $row = $stmt->fetch();
        return $row ? self::mapRow($row) : null;
    }

    public static function delete($tenantId, $listName, $id)
    {
        $stmt = Database::connection()->prepare('DELETE FROM custom_lists WHERE id = ? AND list_name = ? AND tenant_id = ?');
        return $stmt->execute([$id, $listName, $tenantId]);
    }
}
