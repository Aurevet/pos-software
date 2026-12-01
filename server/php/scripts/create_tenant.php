<?php
// Provision a business (tenant) and its first login from the command line.
//
// New tenant + owner login:
//   php scripts/create_tenant.php --name "Acme Retail" --currency INR --timezone Asia/Kolkata \
//       --username acme_admin --password "S0meStrongPass!" --display-name "Acme Admin"
//
// Add a login to an existing tenant (role: admin | manager | cashier):
//   php scripts/create_tenant.php --existing-tenant-id 1 --username till2 --password secret123 --role cashier

require __DIR__ . '/cli.php';

use App\Framework\Database;
use App\Models\TenantModel;
use App\Models\UserModel;

$username = argValue('username');
$password = argValue('password');
if (!$username || !$password) {
    fwrite(STDERR, "Error: --username and --password are required.\n");
    exit(1);
}
if (UserModel::findByUsername($username)) {
    fwrite(STDERR, "Error: username '$username' is already taken.\n");
    exit(1);
}

$existingTenantId = argValue('existing-tenant-id');
if ($existingTenantId) {
    $tenant = TenantModel::findById((int) $existingTenantId);
    if (!$tenant) {
        fwrite(STDERR, "Error: tenant id $existingTenantId does not exist.\n");
        exit(1);
    }
    $tenantId = (int) $tenant['id'];
    echo "Using existing tenant #$tenantId ({$tenant['name']})\n";
} else {
    $name = argValue('name');
    if (!$name) {
        fwrite(STDERR, "Error: --name is required when not using --existing-tenant-id.\n");
        exit(1);
    }
    $tenantId = TenantModel::create([
        'name' => $name,
        'region' => argValue('region', ''),
        'timezone' => argValue('timezone', 'UTC'),
        'currency' => argValue('currency', 'USD'),
    ]);
    echo "Created tenant #$tenantId ($name)\n";
}

UserModel::create($tenantId, [
    'username' => $username,
    'passwordHash' => password_hash($password, PASSWORD_BCRYPT),
    'displayName' => argValue('display-name', $username),
    'role' => argValue('role', 'admin'),
]);

echo "Created user '$username' for tenant #$tenantId.\n";
