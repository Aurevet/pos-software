<?php
namespace App\Models;

use App\Framework\Database;

// Aggregations for the dashboard, reports and end-of-day (Z) report. Only
// paid sales count towards revenue; refunds are reported separately.
class ReportModel
{
    private static function rows($sql, array $params)
    {
        $stmt = Database::connection()->prepare($sql);
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public static function summary($tenantId, $from, $to)
    {
        $start = $from . ' 00:00:00';
        $end = $to . ' 23:59:59';
        $range = [$tenantId, $start, $end];

        $totals = self::rows(
            "SELECT
                COUNT(CASE WHEN status = 'paid' THEN 1 END) AS orders,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN total END), 0) AS revenue,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN subtotal END), 0) AS gross,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN discount END), 0) AS discount,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN tax END), 0) AS tax,
                COALESCE(SUM(CASE WHEN status = 'paid' THEN round_off END), 0) AS roundOff,
                COUNT(CASE WHEN status = 'refunded' THEN 1 END) AS refunds,
                COALESCE(SUM(CASE WHEN status = 'refunded' THEN total END), 0) AS refundAmount,
                COUNT(DISTINCT CASE WHEN status = 'paid' THEN customer_id END) AS customers
             FROM sales WHERE tenant_id = ? AND created_at BETWEEN ? AND ?",
            $range
        )[0];

        $cost = self::rows(
            "SELECT COALESCE(SUM(si.quantity * p.cost), 0) AS cost
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             LEFT JOIN products p ON p.id = si.product_id
             WHERE s.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = 'paid'",
            $range
        )[0]['cost'];

        $byDay = self::rows(
            "SELECT DATE(created_at) AS day, COUNT(*) AS orders, SUM(total) AS revenue
             FROM sales WHERE tenant_id = ? AND created_at BETWEEN ? AND ? AND status = 'paid'
             GROUP BY DATE(created_at) ORDER BY day",
            $range
        );

        $byHour = self::rows(
            "SELECT HOUR(created_at) AS hour, COUNT(*) AS orders, SUM(total) AS revenue
             FROM sales WHERE tenant_id = ? AND created_at BETWEEN ? AND ? AND status = 'paid'
             GROUP BY HOUR(created_at) ORDER BY hour",
            $range
        );

        $byPayment = self::rows(
            "SELECT sp.method, COUNT(DISTINCT sp.sale_id) AS orders, SUM(sp.amount) AS amount
             FROM sale_payments sp JOIN sales s ON s.id = sp.sale_id
             WHERE s.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = 'paid'
             GROUP BY sp.method ORDER BY amount DESC",
            $range
        );

        $byOrderType = self::rows(
            "SELECT order_type AS orderType, COUNT(*) AS orders, SUM(total) AS revenue
             FROM sales WHERE tenant_id = ? AND created_at BETWEEN ? AND ? AND status = 'paid'
             GROUP BY order_type ORDER BY revenue DESC",
            $range
        );

        $byCategory = self::rows(
            "SELECT COALESCE(NULLIF(si.category, ''), 'uncategorised') AS category, SUM(si.quantity) AS quantity, SUM(si.total) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = 'paid'
             GROUP BY category ORDER BY revenue DESC",
            $range
        );

        $topProducts = self::rows(
            "SELECT si.name, si.sku, SUM(si.quantity) AS quantity, SUM(si.total) AS revenue
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = 'paid'
             GROUP BY si.name, si.sku ORDER BY revenue DESC LIMIT 10",
            $range
        );

        $byCashier = self::rows(
            "SELECT cashier_name AS cashier, COUNT(*) AS orders, SUM(total) AS revenue
             FROM sales WHERE tenant_id = ? AND created_at BETWEEN ? AND ? AND status = 'paid'
             GROUP BY cashier_name ORDER BY revenue DESC",
            $range
        );

        $taxByRate = self::rows(
            "SELECT si.tax_rate AS rate, SUM(si.total - CASE WHEN si.tax_amount > 0 THEN si.tax_amount ELSE 0 END) AS taxable, SUM(si.tax_amount) AS tax
             FROM sale_items si JOIN sales s ON s.id = si.sale_id
             WHERE s.tenant_id = ? AND s.created_at BETWEEN ? AND ? AND s.status = 'paid'
             GROUP BY si.tax_rate ORDER BY si.tax_rate",
            $range
        );

        $num = function (array $rows, array $floatKeys) {
            return array_map(function ($r) use ($floatKeys) {
                foreach ($floatKeys as $k) {
                    $r[$k] = round((float) $r[$k], 2);
                }
                return $r;
            }, $rows);
        };

        $revenue = (float) $totals['revenue'];
        $orders = (int) $totals['orders'];
        $netSales = $revenue - (float) $totals['tax'];

        return [
            'from' => $from,
            'to' => $to,
            'totals' => [
                'orders' => $orders,
                'revenue' => round($revenue, 2),
                'gross' => round((float) $totals['gross'], 2),
                'discount' => round((float) $totals['discount'], 2),
                'tax' => round((float) $totals['tax'], 2),
                'roundOff' => round((float) $totals['roundOff'], 2),
                'netSales' => round($netSales, 2),
                'cost' => round((float) $cost, 2),
                'profit' => round($netSales - (float) $cost, 2),
                'averageOrder' => $orders ? round($revenue / $orders, 2) : 0,
                'refunds' => (int) $totals['refunds'],
                'refundAmount' => round((float) $totals['refundAmount'], 2),
                'customers' => (int) $totals['customers'],
            ],
            'byDay' => $num($byDay, ['revenue', 'orders']),
            'byHour' => $num($byHour, ['revenue', 'orders']),
            'byPayment' => $num($byPayment, ['amount', 'orders']),
            'byOrderType' => $num($byOrderType, ['revenue', 'orders']),
            'byCategory' => $num($byCategory, ['revenue', 'quantity']),
            'topProducts' => $num($topProducts, ['revenue', 'quantity']),
            'byCashier' => $num($byCashier, ['revenue', 'orders']),
            'taxByRate' => $num($taxByRate, ['rate', 'taxable', 'tax']),
        ];
    }

    public static function lowStock($tenantId, $limit = 8)
    {
        $limit = (int) $limit;
        return array_map([ProductModel::class, 'mapRow'], self::rows(
            "SELECT * FROM products WHERE tenant_id = ? AND active = 1 AND track_stock = 1 AND stock <= min_stock
             ORDER BY (stock - min_stock) ASC LIMIT $limit",
            [$tenantId]
        ));
    }
}
