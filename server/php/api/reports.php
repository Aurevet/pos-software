<?php
require_once __DIR__ . '/../bootstrap.php';

use App\Framework\Auth;
use App\Models\ReportModel;

route([
    'GET' => function () {
        $today = date('Y-m-d');
        $from = validDate(q('from')) ? q('from') : $today;
        $to = validDate(q('to')) ? q('to') : $from;
        if ($from > $to) {
            [$from, $to] = [$to, $from];
        }
        // Cashiers may only see today's figures (for their end-of-day close).
        if (!Auth::hasRole('manager') && ($from !== $today || $to !== $today)) {
            fail('You do not have permission to view past reports', 403);
        }
        $report = ReportModel::summary(Auth::tenantId(), $from, $to);
        if (q('lowStock')) {
            $report['lowStock'] = ReportModel::lowStock(Auth::tenantId(), 8);
        }
        $report['today'] = $today;
        respond($report);
    },
]);
