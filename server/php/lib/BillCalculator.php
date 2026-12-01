<?php
namespace App\Framework;

// Computes a bill's totals. The frontend runs the same algorithm
// (calcBill in assets/js/core.js) for the live preview, but the server's
// result is the one that gets stored — client totals are never trusted.
//
// Steps per line: gross = price × qty, minus the line discount, minus a
// proportional share of the bill discount = net. Tax is then added on top
// of net (exclusive pricing) or extracted from it (inclusive pricing).
class BillCalculator
{
    public static function r2($value)
    {
        return round((float) $value + 0.0, 2);
    }

    /**
     * @param array $items        [['price','quantity','discount','taxRate', ...], ...]
     * @param array $billDiscount ['type' => 'amount'|'percent', 'value' => number]
     * @param array $settings     ['pricesIncludeTax' => bool, 'roundTotals' => bool]
     */
    public static function calculate(array $items, array $billDiscount, array $settings)
    {
        $inclusive = !empty($settings['pricesIncludeTax']);
        $roundTotals = !empty($settings['roundTotals']);

        $lines = [];
        $subtotal = 0;
        $net0Sum = 0;
        foreach ($items as $item) {
            $price = max(0, (float) ($item['price'] ?? 0));
            $qty = max(0, (float) ($item['quantity'] ?? 0));
            $gross = self::r2($price * $qty);
            $lineDiscount = min($gross, max(0, self::r2($item['discount'] ?? 0)));
            $net0 = self::r2($gross - $lineDiscount);
            $lines[] = array_merge($item, [
                'price' => $price,
                'quantity' => $qty,
                'gross' => $gross,
                'lineDiscount' => $lineDiscount,
                'net0' => $net0,
                'taxRate' => max(0, (float) ($item['taxRate'] ?? 0)),
            ]);
            $subtotal += $gross;
            $net0Sum += $net0;
        }

        $type = ($billDiscount['type'] ?? 'amount') === 'percent' ? 'percent' : 'amount';
        $value = max(0, (float) ($billDiscount['value'] ?? 0));
        $billDisc = $type === 'percent' ? $net0Sum * min($value, 100) / 100 : min($value, $net0Sum);
        $billDisc = self::r2($billDisc);

        $allocated = 0;
        $lastIndex = count($lines) - 1;
        $tax = 0;
        $rawTotal = 0;
        $discountTotal = 0;
        foreach ($lines as $i => &$line) {
            if ($i === $lastIndex) {
                $share = self::r2($billDisc - $allocated);
            } else {
                $share = $net0Sum > 0 ? self::r2($billDisc * $line['net0'] / $net0Sum) : 0;
                $allocated += $share;
            }
            $net = max(0, self::r2($line['net0'] - $share));
            $rate = $line['taxRate'];
            if ($inclusive) {
                $lineTax = self::r2($net - $net / (1 + $rate / 100));
                $lineTotal = $net;
            } else {
                $lineTax = self::r2($net * $rate / 100);
                $lineTotal = self::r2($net + $lineTax);
            }
            $line['discount'] = self::r2($line['lineDiscount'] + $share);
            $line['taxAmount'] = $lineTax;
            $line['total'] = $lineTotal;
            $tax += $lineTax;
            $rawTotal += $lineTotal;
            $discountTotal += $line['discount'];
        }
        unset($line);

        $rawTotal = self::r2($rawTotal);
        $total = $roundTotals ? round($rawTotal) : $rawTotal;

        return [
            'lines' => $lines,
            'subtotal' => self::r2($subtotal),
            'discount' => self::r2($discountTotal),
            'tax' => self::r2($tax),
            'roundOff' => self::r2($total - $rawTotal),
            'total' => self::r2($total),
        ];
    }
}
