<?php
namespace App\Models;

use App\Framework\Database;

class SaleModel
{
    private static function mapRow($row, array $items)
    {
        return [
            'id' => (string) $row['id'],
            'invoiceNumber' => $row['invoice_number'],
            'customer' => $row['customer'],
            'date' => $row['sale_date'],
            'subtotal' => (float) $row['subtotal'],
            'discount' => (float) $row['discount'],
            'tax' => (float) $row['tax'],
            'total' => (float) $row['total'],
            'status' => $row['status'],
            'paymentMethod' => $row['payment_method'],
            'createdAt' => $row['created_at'],
            'items' => $items,
        ];
    }

    private static function mapItemRow($row)
    {
        return [
            'sku' => $row['sku'],
            'name' => $row['name'],
            'quantity' => (int) $row['quantity'],
            'price' => (float) $row['price'],
            'total' => (float) $row['total'],
        ];
    }

    public static function loadAll($tenantId)
    {
        $db = Database::connection();
        $stmt = $db->prepare('SELECT * FROM sales WHERE tenant_id = ? ORDER BY created_at DESC, id DESC');
        $stmt->execute([$tenantId]);
        $sales = $stmt->fetchAll();
        if (empty($sales)) {
            return [];
        }

        $ids = array_column($sales, 'id');
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $itemsStmt = $db->prepare("SELECT * FROM sale_items WHERE sale_id IN ($placeholders) AND tenant_id = ?");
        $itemsStmt->execute(array_merge($ids, [$tenantId]));

        $itemsBySale = [];
        foreach ($itemsStmt->fetchAll() as $itemRow) {
            $itemsBySale[$itemRow['sale_id']][] = self::mapItemRow($itemRow);
        }

        return array_map(function ($sale) use ($itemsBySale) {
            return self::mapRow($sale, $itemsBySale[$sale['id']] ?? []);
        }, $sales);
    }

    public static function create($tenantId, array $payload)
    {
        $db = Database::connection();
        $db->beginTransaction();

        try {
            $invoiceNumber = $payload['invoiceNumber'] ?? ('INV-' . strtoupper(uniqid()));

            $stmt = $db->prepare(
                'INSERT INTO sales (tenant_id, invoice_number, customer, sale_date, subtotal, discount, tax, total, status, payment_method)
                 VALUES (:tenantId, :invoiceNumber, :customer, :saleDate, :subtotal, :discount, :tax, :total, :status, :paymentMethod)'
            );
            $stmt->execute([
                ':tenantId' => $tenantId,
                ':invoiceNumber' => $invoiceNumber,
                ':customer' => $payload['customer'] ?? 'Walk-in Customer',
                ':saleDate' => $payload['date'] ?? date('M j'),
                ':subtotal' => $payload['subtotal'] ?? 0,
                ':discount' => $payload['discount'] ?? 0,
                ':tax' => $payload['tax'] ?? 0,
                ':total' => $payload['total'] ?? 0,
                ':status' => $payload['status'] ?? 'Paid',
                ':paymentMethod' => $payload['paymentMethod'] ?? 'Cash',
            ]);
            $saleId = $db->lastInsertId();

            $itemStmt = $db->prepare(
                'INSERT INTO sale_items (tenant_id, sale_id, sku, name, quantity, price, total)
                 VALUES (:tenantId, :saleId, :sku, :name, :quantity, :price, :total)'
            );
            foreach (($payload['items'] ?? []) as $item) {
                $quantity = $item['quantity'] ?? 1;
                $price = $item['price'] ?? 0;
                $itemStmt->execute([
                    ':tenantId' => $tenantId,
                    ':saleId' => $saleId,
                    ':sku' => $item['sku'] ?? '',
                    ':name' => $item['name'] ?? '',
                    ':quantity' => $quantity,
                    ':price' => $price,
                    ':total' => $item['total'] ?? ($price * $quantity),
                ]);
            }

            $db->commit();
        } catch (\Exception $e) {
            $db->rollBack();
            throw $e;
        }

        $stmt = $db->prepare('SELECT * FROM sales WHERE id = ? AND tenant_id = ?');
        $stmt->execute([$saleId, $tenantId]);
        $saleRow = $stmt->fetch();

        $itemsStmt = $db->prepare('SELECT * FROM sale_items WHERE sale_id = ? AND tenant_id = ?');
        $itemsStmt->execute([$saleId, $tenantId]);
        $items = array_map([self::class, 'mapItemRow'], $itemsStmt->fetchAll());

        return self::mapRow($saleRow, $items);
    }
}
