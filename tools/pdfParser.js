/**
 * PDF Parser for Indian GST Purchase Invoices
 * Extracts wholesale data: bill info, products, quantities, pricing
 */

const WHOLESALE_DISCOUNT = 0.48; // 48% discount → MRP = price / 0.52

/**
 * Extract wholesaler name from PDF text
 * Looks for the company name in the invoice header, before the bill-to block
 */
function extractWholesalerName(text) {
  const lines = text.split(/\r?\n/);

  for (const rawLine of lines) {
    if (/^\s*(?:bill|billed)\s+to\b/i.test(rawLine)) break;
    const line = rawLine.trim();

    // Skip invoice metadata, addresses, and contact details.
    if (
      !line ||
      /^(?:GSTIN\b|TAX INVOICE\b|UDYAM\b|PAN\b|MSME\b|Mfrs\b|Works\b|Head Office\b|Godown\b|Mob(?:ile)?\b|E-mail\b|Email\b|Website\b|Invoice No\b|Date of\b)/i.test(line) ||
      /:/.test(line)
    ) {
      continue;
    }

    if (/^[A-Za-z][A-Za-z0-9 &.'()-]*$/.test(line) && /[A-Za-z]{3}/.test(line)) {
      return line.trim();
    }
  }

  return "";
}

/**
 * Extract bill number from PDF text
 * Looks for "Invoice No." pattern
 */
function extractBillNumber(text) {
  const invoiceNoMatch = text.match(/Invoice\s+No\.?\s*:?\s*([^\s\n]+)/i);
  if (invoiceNoMatch) {
    return invoiceNoMatch[1].trim();
  }
  return "";
}

/**
 * Extract a labeled invoice date and convert it to YYYY-MM-DD.
 */
function extractBillDate(text) {
  const dateMatch = text.match(
    /(?:Date\s+of\s+Invoice|Invoice\s+Date|Dated|Date)\s*:?\s*(\d{1,2})[-/. ]([A-Za-z]{3,9}|\d{1,2})[-/. ](\d{2,4})/i,
  );
  if (!dateMatch) return "";

  const day = Number(dateMatch[1]);
  const monthNames = [
    "jan", "feb", "mar", "apr", "may", "jun",
    "jul", "aug", "sep", "oct", "nov", "dec",
  ];
  const monthPart = dateMatch[2];
  const month = /^\d+$/.test(monthPart)
    ? Number(monthPart)
    : monthNames.findIndex((name) => name === monthPart.slice(0, 3).toLowerCase()) + 1;
  const yearPart = dateMatch[3];
  const year = Number(yearPart.length === 2 ? `20${yearPart}` : yearPart);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    month < 1 ||
    month > 12 ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return "";
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Extract the invoice grand total, not the subtotal or tax-summary total.
 */
function extractTotalAmount(text) {
  const lines = text.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*(?:Grand\s+)?Total\s*:/i.test(lines[i])) continue;

    const amounts = lines[i].match(/[\d,]+\.\d{2}/g);
    if (amounts && amounts.length > 0) {
      return Number(amounts[amounts.length - 1].replace(/,/g, ""));
    }

    const nextLine = lines.slice(i + 1).find((line) => line.trim());
    const nextLineAmount = nextLine?.match(/^\s*(?:INR\s*)?([\d,]+\.\d{2})\s*$/i);
    return nextLineAmount ? Number(nextLineAmount[1].replace(/,/g, "")) : null;
  }

  return null;
}

/**
 * Find the product table start line (contains headers like Description, HSN, Qty, Price)
 */
function findTableStart(lines) {
  for (let i = 0; i < lines.length; i++) {
    let header = "";
    for (let offset = 0; offset < 15 && i + offset < lines.length; offset++) {
      header += ` ${lines[i + offset].toLowerCase()}`;
      if (
        (header.includes("description") || header.includes("goods")) &&
        (header.includes("hsn") || header.includes("code")) &&
        (header.includes("qty") || header.includes("quantity"))
      ) {
        return i + 1;
      }
    }
  }

  return -1;
}

/**
 * Check if a line is a footer keyword
 */
function isFooterLine(line) {
  const footerPatterns = [
    "Sub Total",
    "Grand Total",
    "IGST",
    "CGST",
    "SGST",
    "Freight",
    "Forwa",
    "Amount in Words",
    "Rounded Off",
    "Terms",
    "Bank",
    "Note",
    "Signature",
  ];

  return footerPatterns.some((pattern) => line.includes(pattern));
}

/**
 * Parse a single product row
 * Format: S.N. | Description | HSN | Pcs/Box | No.of Bag | Qty | Unit | Price | Amount
 */
function parseProductRow(line) {
  if (!/^\d+\./.test(line.trim())) return null;

  // Extract first 8-digit HSN code
  const hsnMatch = line.match(/(\d{8})/);
  if (!hsnMatch) return null;
  const hsnCode = hsnMatch[1];
  const hsnIndex = line.indexOf(hsnCode);

  // Product name = between serial number and HSN
  const productName = line
    .substring(0, hsnIndex)
    .replace(/^\s*\d+\.\s*/, "")
    .trim();
  if (!productName) return null;

  // Everything after HSN
  const afterHSN = line.substring(hsnIndex + hsnCode.length);

  // Find unit word
  const unitMatch = afterHSN.match(
    /(BOX|PCS|KGS|KG|NOS|MTR|PKT|SET|ROLL|PAIR|PC)/i,
  );
  if (!unitMatch) return null;
  const unitRaw = unitMatch[1].toUpperCase();
  const unit = unitRaw === "KGS" ? "KG" : unitRaw;
  const unitIndex = afterHSN.indexOf(unitMatch[0]);

  // beforeUnit: contains pcs_per_box + no_of_bag + qty all merged
  const beforeUnit = afterHSN.substring(0, unitIndex);

  // afterUnit: contains price and amount
  const afterUnit = afterHSN.substring(unitIndex + unitMatch[0].length);

  // KEY FIX: qty always ends in .00 and is at most 4 digits before decimal
  // e.g. "80020.00" → Pcs/Box=800, Qty=20.00
  // e.g. "500125.00" → Pcs/Box=500, NoBag=1, Qty=25.00
  // e.g. "240160.00" → Pcs/Box=240, NoBag=1, Qty=60.00
  // Strategy: match last decimal, then take only last 1-4 digits of integer part
  // Price = first decimal after unit
  const priceMatches = [...afterUnit.matchAll(/([\d,]+\.\d{2})/g)];
  if (!priceMatches.length) return null;
  const costPrice = parseFloat(priceMatches[0][1].replace(/,/g, ""));
  if (costPrice <= 0) return null;

  // Amount = last decimal after unit (always qty × price)
  const amountMatches = [...afterUnit.matchAll(/([\d,]+\.\d{2})/g)];
  if (amountMatches.length < 2) return null;
  const amount = parseFloat(
    amountMatches[amountMatches.length - 1][1].replace(/,/g, ""),
  );

  // Derive qty from amount ÷ price — 100% accurate, no guessing
  const quantity = parseFloat((amount / costPrice).toFixed(2));
  if (quantity <= 0) return null;

  return {
    product_name: productName,
    hsn_code: hsnCode,
    quantity,
    unit,
    cost_price: costPrice,
    selling_rate: costPrice,
    mrp: parseFloat((costPrice / (1 - WHOLESALE_DISCOUNT)).toFixed(2)),
  };
}

/**
 * Parse rows where PDF text extraction joins the columns together:
 * description, amount, unit price, list price, unit, quantity, and HSN.
 */
function parseCompactProductRow(line) {
  const rowMatch = line.match(
    /^\s*\d+\s*(.+?)(BOX|PCS|KGS|KG|NOS|MTR|PKT|SET|ROLL|PAIR|PC)(\d+(?:\.\d+)?)\s*(\d{8})\s*$/i,
  );
  if (!rowMatch) return null;

  const prefix = rowMatch[1];
  const unitRaw = rowMatch[2].toUpperCase();
  const quantity = Number(rowMatch[3]);
  const hsnCode = rowMatch[4];
  const priceMatches = [...prefix.matchAll(/[\d,]+\.\d{2}/g)];
  const productName = priceMatches.length > 0
    ? prefix.slice(0, priceMatches[0].index).trim()
    : "";
  const priceTokens = priceMatches.map((match) => match[0]);
  const amount = priceTokens.length > 0
    ? Number(priceTokens[0].replace(/,/g, ""))
    : 0;
  const costPrice = priceTokens.length > 1
    ? Number(priceTokens[1].replace(/,/g, ""))
    : 0;
  const valueTokens = prefix.match(/[\d,]+(?:\.\d{1,2})?/g) || [];
  const mrp = valueTokens.length > 0
    ? Number(valueTokens[valueTokens.length - 1].replace(/,/g, ""))
    : 0;

  if (!productName || quantity <= 0 || amount <= 0 || costPrice <= 0 || mrp <= 0) {
    return null;
  }

  return {
    product_name: productName,
    hsn_code: hsnCode,
    quantity,
    unit: unitRaw === "KGS" ? "KG" : unitRaw,
    cost_price: costPrice,
    selling_rate: costPrice,
    mrp,
  };
}

/**
 * Extract all products from PDF text
 */
function extractProducts(text) {
  const lines = text.split("\n");
  const products = [];

  const tableStartIdx = findTableStart(lines);
  if (tableStartIdx === -1) return products;

  for (let i = tableStartIdx; i < lines.length; i++) {
    const line = lines[i].trim();

    if (!line) continue;
    if (isFooterLine(line)) break;

    // Product rows may use either "1." or a serial number joined to the code.
    if (!/^\d+/.test(line)) continue;

    const product = parseProductRow(line) || parseCompactProductRow(line);
    if (product) products.push(product);
  }

  return products;
}

/**
 * Calculate confidence score (0-100)
 */
function calculateConfidence(result) {
  let score = 0;

  if (result.wholesaler_name) score += 20;
  if (result.bill_number) score += 20;
  if (result.bill_date) score += 10;
  if (result.products.length > 0) score += 30;

  // Bonus: if most products have HSN codes
  if (result.products.length > 0) {
    const productsWithHSN = result.products.filter((p) => p.hsn_code).length;
    if (productsWithHSN / result.products.length > 0.7) {
      score += 20;
    }
  }

  return Math.min(100, score);
}

/**
 * Main parser: extract all data from raw PDF text
 */
function parsePurchaseInvoice(rawText) {
  const result = {
    wholesaler_name: extractWholesalerName(rawText),
    bill_number: extractBillNumber(rawText),
    bill_date: extractBillDate(rawText),
    total_amount: extractTotalAmount(rawText),
    products: extractProducts(rawText),
  };

  result.confidence = calculateConfidence(result);

  return result;
}

module.exports = {
  parsePurchaseInvoice,
  WHOLESALE_DISCOUNT,
};
