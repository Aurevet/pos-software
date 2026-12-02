// Bill totals. Identical algorithm to App.calcBill in assets/js/core.js
// (the browser preview); the server's result is the one that is stored.
//
// Per line: gross = price × qty, minus line discount, minus a proportional
// share of the bill discount = net. Tax is added on top of net (exclusive
// pricing) or extracted from it (inclusive pricing).
'use strict';

const { r2 } = require('./lib');

function calculate(items, billDiscount = {}, settings = {}) {
  const inclusive = !!settings.pricesIncludeTax;
  const lines = [];
  let subtotal = 0;
  let net0Sum = 0;
  for (const item of items) {
    const price = Math.max(0, Number(item.price) || 0);
    const quantity = Math.max(0, Number(item.quantity) || 0);
    const gross = r2(price * quantity);
    const lineDiscount = Math.min(gross, Math.max(0, r2(item.discount || 0)));
    const net0 = r2(gross - lineDiscount);
    lines.push({ ...item, price, quantity, gross, lineDiscount, net0, taxRate: Math.max(0, Number(item.taxRate) || 0) });
    subtotal += gross;
    net0Sum += net0;
  }

  const value = Math.max(0, Number(billDiscount && billDiscount.value) || 0);
  let billDisc = billDiscount && billDiscount.type === 'percent' ? (net0Sum * Math.min(value, 100)) / 100 : Math.min(value, net0Sum);
  billDisc = r2(billDisc);

  let allocated = 0;
  let tax = 0;
  let raw = 0;
  let discount = 0;
  lines.forEach((line, i) => {
    let share;
    if (i === lines.length - 1) share = r2(billDisc - allocated);
    else {
      share = net0Sum > 0 ? r2((billDisc * line.net0) / net0Sum) : 0;
      allocated += share;
    }
    const net = Math.max(0, r2(line.net0 - share));
    const rate = line.taxRate;
    if (inclusive) {
      line.taxAmount = r2(net - net / (1 + rate / 100));
      line.total = net;
    } else {
      line.taxAmount = r2((net * rate) / 100);
      line.total = r2(net + line.taxAmount);
    }
    line.discount = r2(line.lineDiscount + share);
    tax += line.taxAmount;
    raw += line.total;
    discount += line.discount;
  });
  raw = r2(raw);
  const total = settings.roundTotals ? Math.round(raw) : raw;
  return { lines, subtotal: r2(subtotal), discount: r2(discount), tax: r2(tax), roundOff: r2(total - raw), total: r2(total) };
}

module.exports = { calculate };
