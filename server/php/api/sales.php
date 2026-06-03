<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');

$base = __DIR__ . '/../data';
if (!file_exists($base)) mkdir($base, 0777, true);
$salesFile = $base . '/sales.json';
if (!file_exists($salesFile)) file_put_contents($salesFile, json_encode([]));

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') exit;

// load sales list
$sales = json_decode(file_get_contents($salesFile), true);

if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    echo json_encode($sales);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $new = $input;
    $new['id'] = uniqid();
    $new['createdAt'] = date('c');
    array_unshift($sales, $new);
    // persist sales with file lock
    $sf = fopen($salesFile, 'c+');
    if ($sf) {
        if (flock($sf, LOCK_EX)) {
            ftruncate($sf, 0);
            rewind($sf);
            fwrite($sf, json_encode($sales, JSON_PRETTY_PRINT));
            fflush($sf);
            flock($sf, LOCK_UN);
        }
        fclose($sf);
    } else {
        // fallback
        file_put_contents($salesFile, json_encode($sales, JSON_PRETTY_PRINT));
    }

    // decrement product stocks safely
    $productsFile = __DIR__ . '/../data/products.json';
    if (!file_exists($productsFile)) file_put_contents($productsFile, json_encode([]));
    $pf = fopen($productsFile, 'c+');
    if ($pf) {
        if (flock($pf, LOCK_EX)) {
            $raw = stream_get_contents($pf);
            $products = $raw ? json_decode($raw, true) : [];

            // adjust stock by SKU
            if (!empty($new['items']) && is_array($new['items'])) {
                foreach ($new['items'] as $it) {
                    $sku = $it['sku'] ?? null;
                    $qty = intval($it['quantity'] ?? 0);
                    if (!$sku || $qty <= 0) continue;
                    foreach ($products as &$p) {
                        if (isset($p['sku']) && $p['sku'] == $sku) {
                            $p['stock'] = max(0, intval($p['stock'] ?? 0) - $qty);
                            break;
                        }
                    }
                    unset($p);
                }
            }

            // write back products
            ftruncate($pf, 0);
            rewind($pf);
            fwrite($pf, json_encode($products, JSON_PRETTY_PRINT));
            fflush($pf);
            flock($pf, LOCK_UN);
        }
        fclose($pf);
    } else {
        // fallback simple write
        $products = json_decode(file_get_contents($productsFile), true);
        if (!empty($new['items']) && is_array($new['items'])) {
            foreach ($new['items'] as $it) {
                $sku = $it['sku'] ?? null;
                $qty = intval($it['quantity'] ?? 0);
                if (!$sku || $qty <= 0) continue;
                foreach ($products as &$p) {
                    if (isset($p['sku']) && $p['sku'] == $sku) {
                        $p['stock'] = max(0, intval($p['stock'] ?? 0) - $qty);
                        break;
                    }
                }
                unset($p);
            }
        }
        file_put_contents($productsFile, json_encode($products, JSON_PRETTY_PRINT));
    }

    echo json_encode($new);
    exit;
}

http_response_code(405);
echo json_encode(['error'=>'method not allowed']);
?>