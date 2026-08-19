<?php
// Provisioning CLI for the operator -- there is no public signup. Run this
// manually from a terminal for each new customer, then hand over the
// username/password over a secure channel.
//
// New tenant + its first user:
//   php scripts/create_tenant.php --name "Acme Retail" --region "US" --timezone "America/New_York" --currency USD --username acme_admin --password "S0meStrongPass!" --display-name "Acme Admin"
//
// Add a user to an already-provisioned tenant (e.g. seeding the demo tenant
// from database/schema.sql, whose id is 1):
//   php scripts/create_tenant.php --existing-tenant-id 1 --username admin --password admin123 --display-name "Admin User"

require_once __DIR__ . '/../lib/Database.php';
require_once __DIR__ . '/../models/UserModel.php';

use App\Framework\Database;
use App\Models\UserModel;

function argValue($name, $default = null)
{
    global $argv;
    foreach ($argv as $i => $arg) {
        if ($arg === "--$name" && isset($argv[$i + 1])) {
            return $argv[$i + 1];
        }
    }
    return $default;
}

$username = argValue('username');
$password = argValue('password');
if (!$username || !$password) {
    fwrite(STDERR, "Error: --username and --password are required.\n");
    exit(1);
}

$db = Database::connection();

// Usernames are global (no tenant selector on the login form), so this must
// be checked explicitly -- the UNIQUE constraint would also catch it, but a
// clear pre-check avoids a raw SQL error and any partial writes.
$stmt = $db->prepare('SELECT id FROM users WHERE username = ?');
$stmt->execute([$username]);
if ($stmt->fetch()) {
    fwrite(STDERR, "Error: username '$username' is already taken by another tenant's user.\n");
    exit(1);
}

$existingTenantId = argValue('existing-tenant-id');
if ($existingTenantId) {
    $tenantId = (int) $existingTenantId;
    $check = $db->prepare('SELECT id, name FROM tenants WHERE id = ?');
    $check->execute([$tenantId]);
    $tenant = $check->fetch();
    if (!$tenant) {
        fwrite(STDERR, "Error: tenant id $tenantId does not exist.\n");
        exit(1);
    }
    echo "Using existing tenant #{$tenant['id']} ({$tenant['name']})\n";
} else {
    $name = argValue('name');
    if (!$name) {
        fwrite(STDERR, "Error: --name is required when not using --existing-tenant-id.\n");
        exit(1);
    }

    $stmt = $db->prepare(
        'INSERT INTO tenants (name, region, timezone, currency, status) VALUES (?, ?, ?, ?, "active")'
    );
    $stmt->execute([
        $name,
        argValue('region', ''),
        argValue('timezone', 'UTC'),
        argValue('currency', 'USD'),
    ]);
    $tenantId = (int) $db->lastInsertId();
    echo "Created tenant #$tenantId ($name)\n";
}

UserModel::create($tenantId, [
    'username' => $username,
    'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
    'displayName' => argValue('display-name', $username),
    'role' => argValue('role', 'admin'),
]);

echo "Created user '$username' for tenant #$tenantId.\n";
echo "Hand these credentials to the customer over a secure channel -- they are not logged or stored anywhere else.\n";
