<?php
namespace App\Models;

use App\Framework\Database;

class SettingsModel
{
    // Every setting the app understands, with its default. Unknown keys sent
    // by the client are dropped; missing keys fall back to these.
    const DEFAULTS = [
        'businessName' => '',
        'address' => '',
        'phone' => '',
        'email' => '',
        'taxId' => '',
        'taxLabel' => 'GST',
        'currency' => 'USD',
        'locale' => 'en-US',
        'timezone' => 'UTC',
        'invoicePrefix' => 'INV-',
        'receiptHeader' => '',
        'receiptFooter' => 'Thank you for your visit!',
        'receiptWidth' => '80',
        'showTaxBreakdown' => true,
        'pricesIncludeTax' => false,
        'roundTotals' => false,
        'enableTables' => true,
        'orderTypes' => ['counter', 'dine-in', 'takeaway', 'delivery'],
        'defaultOrderType' => 'counter',
        'loyaltyEnabled' => true,
        'loyaltyPointsPer100' => 1,
        'askCustomer' => false,
        'autoPrint' => false,
        'allowOversell' => true,
    ];

    const BOOL_KEYS = ['showTaxBreakdown', 'pricesIncludeTax', 'roundTotals', 'enableTables', 'loyaltyEnabled', 'askCustomer', 'autoPrint', 'allowOversell'];

    public static function get($tenantId)
    {
        $stmt = Database::connection()->prepare('SELECT data, invoice_seq FROM tenant_settings WHERE tenant_id = ?');
        $stmt->execute([$tenantId]);
        $row = $stmt->fetch();
        $data = $row ? (json_decode($row['data'], true) ?: []) : [];
        $settings = array_merge(self::DEFAULTS, array_intersect_key($data, self::DEFAULTS));
        $settings['invoiceSeq'] = $row ? (int) $row['invoice_seq'] : 0;
        return $settings;
    }

    public static function sanitize(array $input)
    {
        $clean = [];
        foreach (self::DEFAULTS as $key => $default) {
            if (!array_key_exists($key, $input)) {
                continue;
            }
            $value = $input[$key];
            if (in_array($key, self::BOOL_KEYS, true)) {
                $clean[$key] = (bool) $value;
            } elseif (is_array($default)) {
                $clean[$key] = array_values(array_filter(array_map('strval', (array) $value)));
            } elseif (is_int($default)) {
                $clean[$key] = max(0, (int) $value);
            } else {
                $clean[$key] = trim(mb_substr((string) $value, 0, 1000));
            }
        }
        if (isset($clean['timezone']) && !in_array($clean['timezone'], \DateTimeZone::listIdentifiers(), true)) {
            unset($clean['timezone']);
        }
        if (isset($clean['receiptWidth']) && !in_array($clean['receiptWidth'], ['58', '80', 'a4'], true)) {
            $clean['receiptWidth'] = '80';
        }
        return $clean;
    }

    // Merges $changes into the stored settings and returns the result.
    public static function update($tenantId, array $changes)
    {
        $current = self::get($tenantId);
        unset($current['invoiceSeq']);
        $merged = array_merge($current, self::sanitize($changes));

        $stmt = Database::connection()->prepare(
            'INSERT INTO tenant_settings (tenant_id, data) VALUES (?, ?)
             ON DUPLICATE KEY UPDATE data = VALUES(data)'
        );
        $stmt->execute([$tenantId, json_encode($merged)]);

        // Keep the tenants row (used by the operator's admin panel and the
        // login timezone) in sync with the business-facing settings.
        $sync = Database::connection()->prepare('UPDATE tenants SET name = ?, currency = ?, timezone = ? WHERE id = ?');
        $sync->execute([
            $merged['businessName'] !== '' ? $merged['businessName'] : 'My Business',
            $merged['currency'],
            $merged['timezone'],
            $tenantId,
        ]);

        return self::get($tenantId);
    }

    // Reserves the next invoice number. Must be called inside the sale's
    // transaction: the row lock serialises concurrent checkouts.
    public static function nextInvoiceNumber($tenantId, $prefix)
    {
        $db = Database::connection();
        $db->prepare('INSERT IGNORE INTO tenant_settings (tenant_id, data) VALUES (?, ?)')
            ->execute([$tenantId, json_encode(self::DEFAULTS)]);
        $stmt = $db->prepare('SELECT invoice_seq FROM tenant_settings WHERE tenant_id = ? FOR UPDATE');
        $stmt->execute([$tenantId]);
        $next = ((int) $stmt->fetchColumn()) + 1;
        $db->prepare('UPDATE tenant_settings SET invoice_seq = ? WHERE tenant_id = ?')->execute([$next, $tenantId]);
        return $prefix . str_pad((string) $next, 5, '0', STR_PAD_LEFT);
    }
}
