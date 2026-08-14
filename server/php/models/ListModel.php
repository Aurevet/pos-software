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

    public static function loadAll($listName)
    {
        $stmt = Database::connection()->prepare(
            'SELECT * FROM custom_lists WHERE list_name = ? ORDER BY id ASC'
        );
        $stmt->execute([$listName]);
        return array_map([self::class, 'mapRow'], $stmt->fetchAll());
    }

    public static function create($listName, array $payload)
    {
        $db = Database::connection();
        $stmt = $db->prepare(
            'INSERT INTO custom_lists (list_name, name, label, type) VALUES (:listName, :name, :label, :type)'
        );
        $stmt->execute([
            ':listName' => $listName,
            ':name' => $payload['name'],
            ':label' => $payload['label'] ?? null,
            ':type' => $payload['type'] ?? null,
        ]);

        $id = $db->lastInsertId();
        $stmt = $db->prepare('SELECT * FROM custom_lists WHERE id = ?');
        $stmt->execute([$id]);
        return self::mapRow($stmt->fetch());
    }

    public static function update($listName, $id, array $payload)
    {
        $db = Database::connection();

        $fields = [];
        $params = [':id' => $id, ':listName' => $listName];
        foreach (['name', 'label', 'type'] as $field) {
            if (array_key_exists($field, $payload)) {
                $fields[] = "$field = :$field";
                $params[":$field"] = $payload[$field];
            }
        }

        if (!empty($fields)) {
            $sql = 'UPDATE custom_lists SET ' . implode(', ', $fields) . ' WHERE id = :id AND list_name = :listName';
            $stmt = $db->prepare($sql);
            $stmt->execute($params);
        }

        $stmt = $db->prepare('SELECT * FROM custom_lists WHERE id = ? AND list_name = ?');
        $stmt->execute([$id, $listName]);
        $row = $stmt->fetch();
        return $row ? self::mapRow($row) : null;
    }

    public static function delete($listName, $id)
    {
        $stmt = Database::connection()->prepare('DELETE FROM custom_lists WHERE id = ? AND list_name = ?');
        return $stmt->execute([$id, $listName]);
    }
}
