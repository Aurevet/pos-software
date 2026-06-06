<?php
namespace App\Models;

use App\Framework\FileStorage;

class SaleModel
{
    public static function storagePath()
    {
        return __DIR__ . '/../../data/sales.json';
    }

    public static function loadAll()
    {
        return self::ensureIds(FileStorage::readJson(self::storagePath()));
    }

    public static function saveAll(array $sales)
    {
        return FileStorage::writeJson(self::storagePath(), $sales);
    }

    public static function ensureIds(array $sales)
    {
        return array_map(function ($sale) {
            if (!isset($sale['id']) || $sale['id'] === '') {
                $sale['id'] = $sale['invoiceNumber'] ?? uniqid('sale_');
            }
            if (!isset($sale['createdAt'])) {
                $sale['createdAt'] = date('c');
            }
            if (!isset($sale['date'])) {
                $sale['date'] = date('M j');
            }
            if (!isset($sale['status'])) {
                $sale['status'] = 'Paid';
            }
            return $sale;
        }, $sales);
    }

    public static function create(array $payload)
    {
        $sales = self::loadAll();
        $sale = array_merge([
            'id' => uniqid(),
            'createdAt' => date('c'),
            'invoiceNumber' => $payload['invoiceNumber'] ?? 'INV-' . strtoupper(uniqid()),
            'customer' => $payload['customer'] ?? 'Walk-in Customer',
            'status' => $payload['status'] ?? 'Paid',
            'date' => $payload['date'] ?? date('M j')
        ], $payload);

        array_unshift($sales, $sale);
        self::saveAll($sales);
        return $sale;
    }
}
