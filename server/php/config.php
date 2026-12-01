<?php
// Database connection + CORS settings. Defaults below match a stock
// XAMPP/Laragon MySQL install (root user, no password) and a frontend
// served locally on port 8080 — fine for local development.
//
// For a real deployment (a paying customer's environment), don't edit this
// file directly — create server/php/config.local.php instead (gitignored,
// never committed) returning the same array shape with your real
// host/username/password and the origin(s) your frontend is actually
// served from. If that file exists, it's used instead of the defaults here.
$local = __DIR__ . '/config.local.php';
if (file_exists($local)) {
    return require $local;
}

return [
    'host' => '127.0.0.1',
    'port' => '3306',
    'database' => 'simplepos',
    'username' => 'root',
    'password' => '',
    'charset' => 'utf8mb4',
    // Cloud MySQL (TiDB Cloud, Aiven, …) needs TLS: point 'ssl_ca' at a CA
    // bundle file, e.g. 'C:/Program Files/Git/mingw64/etc/ssl/certs/ca-bundle.crt'
    // on Windows or '/etc/ssl/certs/ca-certificates.crt' on Linux.
    'ssl_ca' => '',
    // Origins allowed to make credentialed (cookie-based) requests to this
    // API. Must be exact matches (scheme + host + port) — add every origin
    // the frontend is actually served from.
    'allowed_origins' => [
        'http://localhost:8080',
        'http://127.0.0.1:8080',
    ],
];
