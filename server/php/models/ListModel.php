<?php
namespace App\Models;

use App\Framework\Database;

class ListModel
{
    // Whitelist of manageable list names. Add an entry here (and a matching
    // entry in LIST_DEFINITIONS in scripts.js) to make a new customizable
    // department (e.g. taxRates, discountTypes).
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
        ];
    }

    public static function loadAll($tenantId, $listName)
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM custom_lists WHERE list_name = ? AND tenant_id = ? ORDER BY id ASC'
        );
        $stmt->execute([$listName, $tenantId]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function create($tenantId, $listName, array $payload)
    {
        $db = Database::connection();
        $stmt = $db->prepare(
            'INSERT INTO custom_lists (tenant_id, list_name, name, label, type) VALUES (:tenantId, :listName, :name, :label, :type)'
        );
        $stmt->execute([
            ':tenantId' => $tenantId,
            ':listName' => $listName,
            ':name' => $payload['name'],
            ':label' => $payload['label'] ?? null,
            ':type' => $payload['type'] ?? null,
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
        $params = [':id' => $id, ':listName' => $listName, ':tenantId' => $tenantId];
        foreach (['name', 'label', 'type'] as $field) {
            if (array_key_exists($field, $payload)) {
                $fields[] = "$field = :$field";
                $params[":$field"] = $payload[$field];
            }
        }

        if (!empty($fields)) {
            $sql = 'UPDATE custom_lists SET ' . implode(', ', $fields) . ' WHERE id = :id AND list_name = :listName AND tenant_id = :tenantId';
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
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
