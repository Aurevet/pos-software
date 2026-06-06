<?php
namespace App\Models;

use App\Framework\FileStorage;

class ProductModel
{
    public static function storagePath()
    {
        return __DIR__ . '/../../data/products.json';
    }

    public static function loadAll()
    {
        return self::ensureIds(FileStorage::readJson(self::storagePath()));
    }

    public static function saveAll(array $products)
    {
        return FileStorage::writeJson(self::storagePath(), $products);
    }

    public static function ensureIds(array $products)
    {
        return array_map(function ($product) {
            if (!isset($product['id']) || $product['id'] === '') {
                $product['id'] = $product['sku'] ?? uniqid('prod_');
            }
            if (!isset($product['createdAt'])) {
                $product['createdAt'] = date('c');
            }
            if (!isset($product['active'])) {
                $product['active'] = true;
            }
            return $product;
        }, $products);
    }

    public static function findById($id)
    {
        foreach (self::loadAll() as $product) {
            if (isset($product['id']) && $product['id'] == $id) {
                return $product;
            }
        }
        return null;
    }

    public static function findBySku($sku)
    {
        foreach (self::loadAll() as $product) {
            if (isset($product['sku']) && $product['sku'] == $sku) {
                return $product;
            }
        }
        return null;
    }

    public static function create(array $payload)
    {
        $products = self::loadAll();
        $product = array_merge([
            'id' => uniqid(),
            'createdAt' => date('c'),
            'active' => true
        ], $payload);

        array_unshift($products, $product);
        self::saveAll($products);
        return $product;
    }

    public static function update($id, array $payload)
    {
        $products = self::loadAll();
        foreach ($products as &$product) {
            if (isset($product['id']) && $product['id'] == $id) {
                $product = array_merge($product, $payload);
                self::saveAll($products);
                return $product;
            }
        }
        return null;
    }

    public static function delete($id)
    {
        $products = array_values(array_filter(self::loadAll(), function ($product) use ($id) {
            return !isset($product['id']) || $product['id'] !== $id;
        }));

        return self::saveAll($products);
    }

    public static function decreaseStock(array $items)
    {
        $products = self::loadAll();
        foreach ($items as $item) {
            $sku = $item['sku'] ?? null;
            $qty = max(0, intval($item['quantity'] ?? 0));
            if (!$sku || $qty <= 0) {
                continue;
            }
            foreach ($products as &$product) {
                if (isset($product['sku']) && $product['sku'] == $sku) {
                    $product['stock'] = max(0, intval($product['stock'] ?? 0) - $qty);
                    break;
                }
            }
            unset($product);
        }

        self::saveAll($products);
    }
}
