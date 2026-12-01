<?php
namespace App\Models;

use App\Framework\Database;

class TenantModel
{
    const DEFAULT_LISTS = [
        'categories' => [
            ['name' => 'general', 'label' => 'General', 'color' => '#0F766E'],
        ],
        'tables' => [
            ['name' => 'Table 1', 'label' => 'Main', 'type' => 'table'],
            ['name' => 'Table 2', 'label' => 'Main', 'type' => 'table'],
            ['name' => 'Table 3', 'label' => 'Main', 'type' => 'table'],
            ['name' => 'Table 4', 'label' => 'Main', 'type' => 'table'],
            ['name' => 'Table 5', 'label' => 'Main', 'type' => 'table'],
            ['name' => 'Table 6', 'label' => 'Main', 'type' => 'table'],
        ],
        'paymentMethods' => [
            ['name' => 'Cash'],
            ['name' => 'Card'],
            ['name' => 'UPI'],
        ],
        'units' => [
            ['name' => 'piece', 'label' => 'Piece'],
            ['name' => 'kg', 'label' => 'Kilogram'],
            ['name' => 'g', 'label' => 'Gram'],
            ['name' => 'liter', 'label' => 'Liter'],
            ['name' => 'ml', 'label' => 'Millilitre'],
            ['name' => 'pack', 'label' => 'Pack'],
            ['name' => 'box', 'label' => 'Box'],
        ],
    ];

    private static function mapRow($row)
    {
        return [
            'id' => (string) $row['id'],
            'name' => $row['name'],
            'region' => $row['region'],
            'timezone' => $row['timezone'],
            'currency' => $row['currency'],
            'status' => $row['status'],
            'createdAt' => $row['created_at'],
        ];
    }

    // For the operator's admin panel: every tenant plus its user accounts.
    public static function loadAllWithUsers()
    {
        $db = Database::connection();
        $tenants = $db->query('SELECT * FROM tenants ORDER BY created_at DESC, id DESC')->fetchAll();
        if (empty($tenants)) {
            return [];
        }

        $ids = array_column($tenants, 'id');
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $usersStmt = $db->prepare(
            "SELECT id, tenant_id, username, display_name, role, active, last_login_at
             FROM users WHERE tenant_id IN ($placeholders) ORDER BY id ASC"
        );
        $usersStmt->execute($ids);

        $usersByTenant = [];
        foreach ($usersStmt->fetchAll() as $row) {
            $usersByTenant[$row['tenant_id']][] = [
                'id' => (string) $row['id'],
                'username' => $row['username'],
                'displayName' => $row['display_name'],
                'role' => $row['role'],
                'active' => (bool) $row['active'],
                'lastLoginAt' => $row['last_login_at'],
            ];
        }

        return array_map(function ($tenant) use ($usersByTenant) {
            $mapped = self::mapRow($tenant);
            $mapped['users'] = $usersByTenant[$tenant['id']] ?? [];
            return $mapped;
        }, $tenants);
    }

    public static function findById($id)
    {
        $stmt = Database::connection()->prepare('SELECT * FROM tenants WHERE id = ? LIMIT 1');
        $stmt->execute([$id]);
        $row = $stmt->fetch();
        return $row ? self::mapRow($row) : null;
    }

    // Creates a tenant with its settings row and starter lists (payment
    // methods, units, tables, a category) so a brand-new business can bill
    // straight away.
    public static function create(array $payload)
    {
        $db = Database::connection();
        $timezone = $payload['timezone'] ?? 'UTC';
        if (!in_array($timezone, \DateTimeZone::listIdentifiers(), true)) {
            $timezone = 'UTC';
        }
        $currency = strtoupper(trim($payload['currency'] ?? 'USD')) ?: 'USD';

        $stmt = $db->prepare(
            'INSERT INTO tenants (name, region, timezone, currency, status)
             VALUES (:name, :region, :timezone, :currency, "active")'
        );
        $stmt->execute([
            ':name' => $payload['name'],
            ':region' => $payload['region'] ?? '',
            ':timezone' => $timezone,
            ':currency' => $currency,
        ]);
        $tenantId = (int) $db->lastInsertId();

        SettingsModel::update($tenantId, [
            'businessName' => $payload['name'],
            'currency' => $currency,
            'timezone' => $timezone,
            'locale' => $payload['locale'] ?? self::guessLocale($currency),
            'taxLabel' => self::guessTaxLabel($currency),
        ]);

        $insert = $db->prepare(
            'INSERT INTO custom_lists (tenant_id, list_name, name, label, type, color, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?)'
        );
        foreach (self::DEFAULT_LISTS as $listName => $items) {
            foreach ($items as $i => $item) {
                $insert->execute([
                    $tenantId, $listName, $item['name'], $item['label'] ?? null,
                    $item['type'] ?? null, $item['color'] ?? null, $i,
                ]);
            }
        }

        return $tenantId;
    }

    public static function guessLocale($currency)
    {
        $map = ['INR' => 'en-IN', 'USD' => 'en-US', 'GBP' => 'en-GB', 'EUR' => 'en-IE', 'AED' => 'en-AE', 'AUD' => 'en-AU', 'CAD' => 'en-CA', 'SGD' => 'en-SG'];
        return $map[$currency] ?? 'en-US';
    }

    public static function guessTaxLabel($currency)
    {
        if (in_array($currency, ['INR', 'AUD', 'NZD', 'SGD', 'CAD', 'MYR'], true)) {
            return 'GST';
        }
        if (in_array($currency, ['GBP', 'EUR', 'AED', 'SAR', 'ZAR', 'KES', 'NGN', 'BHD', 'OMR'], true)) {
            return 'VAT';
        }
        return $currency === 'USD' ? 'Sales tax' : 'Tax';
    }

    public static function setStatus($id, $status)
    {
        $stmt = Database::connection()->prepare('UPDATE tenants SET status = ? WHERE id = ?');
        return $stmt->execute([$status, $id]);
    }
}
