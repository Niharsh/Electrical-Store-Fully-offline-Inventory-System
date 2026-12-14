const test = require("node:test");
const assert = require("node:assert/strict");
const { parsePurchaseInvoice } = require("./pdfParser");

test("parses compact invoice rows and a separately labeled invoice date", () => {
  const invoiceText = `GSTIN : 07AAYFB5430D1ZF
UDYAM : UDYAM-DL-06-0033808
Tax Invoice
Bharat Electrical Industries
Head Office.: F -1, Mangol Puri Industrial Area
Bill To :
Ojashwai Electricals
Invoice No. :
BEI/26-27/3347
Dated :
8-Dec-26
S.N.Description of GoodsAmountPrice Per
Unit
Without
Gst
DiscountList
without
Gst
Tax
Rate
List
Price
UnitQty.HSN
Code
1RF01 - 10 A Flat Switch10,824.0013.53Net13.5318 %15.97Pcs80085361010
3RF03 - 10 A Bell Push Flat Switch851.2042.5662.80%114.4118 %135Pcs2085365020
Sub Total
1,83,477.29
Total : -8,513 Pcs2,10,006.00`;

  const result = parsePurchaseInvoice(invoiceText);

  assert.equal(result.wholesaler_name, "Bharat Electrical Industries");
  assert.equal(result.bill_number, "BEI/26-27/3347");
  assert.equal(result.bill_date, "2026-12-08");
  assert.equal(result.total_amount, 210006);
  assert.equal(result.products.length, 2);
  assert.deepEqual(result.products[0], {
    product_name: "RF01 - 10 A Flat Switch",
    hsn_code: "85361010",
    quantity: 800,
    unit: "PCS",
    cost_price: 13.53,
    selling_rate: 13.53,
    mrp: 15.97,
  });
  assert.deepEqual(result.products[1], {
    product_name: "RF03 - 10 A Bell Push Flat Switch",
    hsn_code: "85365020",
    quantity: 20,
    unit: "PCS",
    cost_price: 42.56,
    selling_rate: 42.56,
    mrp: 135,
  });
});

test("retains support for dotted rows and does not invent a missing invoice date", () => {
  const invoiceText = `ABC ELECTRICALS
Invoice No: INV-1
Description HSN Qty
1. Switch 85361010 Pcs 10.00 2.00 20.00`;

  const result = parsePurchaseInvoice(invoiceText);

  assert.equal(result.wholesaler_name, "ABC ELECTRICALS");
  assert.equal(result.bill_date, "");
  assert.equal(result.total_amount, null);
  assert.equal(result.products.length, 1);
  assert.equal(result.products[0].quantity, 2);
  assert.equal(result.products[0].cost_price, 10);
});
