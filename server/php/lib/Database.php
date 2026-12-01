<?php
namespace App\Framework;

class Database
{
    private static $connection = null;

    public static function connection()
    {
        if (self::$connection === null) {
            $config = require __DIR__ . '/../config.php';
            $dsn = sprintf(
                'mysql:host=%s;port=%s;dbname=%s;charset=%s',
                $config['host'],
                $config['port'],
                $config['database'],
                $config['charset']
            );

            $options = [
                \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
                \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
                \PDO::ATTR_EMULATE_PREPARES => false,
            ];
            // Cloud MySQL (TiDB Cloud, Aiven, Azure, AWS RDS…) requires TLS:
            // set 'ssl_ca' in config.local.php to a CA bundle file path.
            if (!empty($config['ssl_ca'])) {
                $options[\PDO::MYSQL_ATTR_SSL_CA] = $config['ssl_ca'];
                $options[\PDO::MYSQL_ATTR_SSL_VERIFY_SERVER_CERT] = $config['ssl_verify'] ?? true;
            }

            self::$connection = new \PDO($dsn, $config['username'], $config['password'], $options);
        }

        return self::$connection;
    }
}
