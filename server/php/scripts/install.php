<?php
// Creates the database from database/schema.sql using the connection in
// config.php / config.local.php (works for local MySQL and cloud MySQL with TLS).
//
//   php scripts/install.php            asks before dropping an existing database
//   php scripts/install.php --yes      no prompt (DROPS the database if it exists!)

require __DIR__ . '/cli.php';

$config = require __DIR__ . '/../config.php';
$dbName = $config['database'];

$options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION];
if (!empty($config['ssl_ca'])) {
    $options[PDO::MYSQL_ATTR_SSL_CA] = $config['ssl_ca'];
    $options[PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = $config['ssl_verify'] ?? true;
}
$dsn = sprintf('mysql:host=%s;port=%s;charset=%s', $config['host'], $config['port'], $config['charset']);
try {
    $pdo = new PDO($dsn, $config['username'], $config['password'], $options);
} catch (PDOException $e) {
    fwrite(STDERR, "Could not connect to {$config['host']}:{$config['port']} — {$e->getMessage()}\n");
    exit(1);
}
echo "Connected to {$config['host']} (" . $pdo->query('SELECT VERSION()')->fetchColumn() . ")\n";

$exists = $pdo->query('SHOW DATABASES LIKE ' . $pdo->quote($dbName))->fetchColumn();
if ($exists && !hasFlag('yes')) {
    echo "Database '$dbName' already exists and will be DELETED with all its data. Type the database name to continue: ";
    if (trim(fgets(STDIN)) !== $dbName) {
        echo "Cancelled.\n";
        exit(1);
    }
}

$sql = file_get_contents(__DIR__ . '/../database/schema.sql');
$sql = preg_replace('/^\s*--.*$/m', '', $sql);                    // strip comment lines
$sql = str_replace('simplepos', '`' . str_replace('`', '', $dbName) . '`', $sql); // honour configured name
$count = 0;
foreach (array_filter(array_map('trim', explode(';', $sql))) as $statement) {
    $pdo->exec($statement);
    $count++;
}
echo "Created database '$dbName' ($count statements).\n";
echo "Next: php scripts/seed_demo.php --days 7   (demo data)  or open /register.html to create a business.\n";
