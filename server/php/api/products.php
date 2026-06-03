<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, OPTIONS');

$base = __DIR__ . '/../data';
if (!file_exists($base)) mkdir($base, 0777, true);
$productsFile = $base . '/products.json';
if (!file_exists($productsFile)) file_put_contents($productsFile, json_encode([]));

$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'OPTIONS') {
    exit;
}

// load products safely
$products = json_decode(file_get_contents($productsFile), true);

if ($method === 'GET') {
    echo json_encode($products);
    exit;
}

$input = json_decode(file_get_contents('php://input'), true);

if ($method === 'POST') {
    $new = $input;
    $new['id'] = uniqid();
    array_unshift($products, $new);

    // write with lock
    $pf = fopen($productsFile, 'c+');
    if ($pf) {
        if (flock($pf, LOCK_EX)) {
            ftruncate($pf, 0);
            rewind($pf);
            fwrite($pf, json_encode($products, JSON_PRETTY_PRINT));
            fflush($pf);
            flock($pf, LOCK_UN);
        }
        fclose($pf);
    } else {
        file_put_contents($productsFile, json_encode($products, JSON_PRETTY_PRINT));
    }

    echo json_encode($new);
    exit;
}

if ($method === 'PUT') {
    $id = $_GET['id'] ?? null;
    if (!$id) { http_response_code(400); echo json_encode(['error'=>'missing id']); exit; }
    $found = false;
    foreach ($products as &$p) {
        if ($p['id'] == $id) {
            $p = array_merge($p, $input);
            $found = true;
            break;
        }
    }
    unset($p);
    if (!$found) { http_response_code(404); echo json_encode(['error'=>'not found']); exit; }

    $pf = fopen($productsFile, 'c+');
    if ($pf) {
        if (flock($pf, LOCK_EX)) {
            ftruncate($pf, 0);
            rewind($pf);
            fwrite($pf, json_encode($products, JSON_PRETTY_PRINT));
            fflush($pf);
            flock($pf, LOCK_UN);
        }
        fclose($pf);
    } else {
        file_put_contents($productsFile, json_encode($products, JSON_PRETTY_PRINT));
    }

    echo json_encode(array_filter($products, function($p) use ($id) { return $p['id']==$id; })[0] ?? null);
    exit;
}

if ($method === 'DELETE') {
    $id = $_GET['id'] ?? null;
    if (!$id) { http_response_code(400); echo json_encode(['error'=>'missing id']); exit; }
    $products = array_values(array_filter($products, function($p) use ($id) { return $p['id'] != $id; }));

    $pf = fopen($productsFile, 'c+');
    if ($pf) {
        if (flock($pf, LOCK_EX)) {
            ftruncate($pf, 0);
            rewind($pf);
            fwrite($pf, json_encode($products, JSON_PRETTY_PRINT));
            fflush($pf);
            flock($pf, LOCK_UN);
        }
        fclose($pf);
    } else {
        file_put_contents($productsFile, json_encode($products, JSON_PRETTY_PRINT));
    }

    echo json_encode(['ok'=>true]);
    exit;
}

http_response_code(405);
echo json_encode(['error'=>'method not allowed']);

?>