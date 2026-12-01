<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\SettingsModel;

route([
    'GET' => function () {
        respond(SettingsModel::get(Auth::tenantId()));
    },
    'PUT' => function () {
        Auth::requireRole('admin');
        $settings = SettingsModel::update(Auth::tenantId(), body());
        Auth::setTimezone($settings['timezone']);
        respond($settings);
    },
]);
